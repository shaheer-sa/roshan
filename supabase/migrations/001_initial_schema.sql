-- =============================================================================
-- Roshan (روشن) - Initial Supabase PostgreSQL Migration (001_initial_schema.sql)
-- =============================================================================
-- Security Architecture:
--   1. User-scoped authenticated reads are protected by Row Level Security (RLS).
--   2. Direct INSERT, UPDATE, and DELETE privileges are REVOKED from public,
--      anon, and authenticated roles so clients cannot bypass Next.js server-side
--      validation via the public Supabase REST API.
--   3. All writes run exclusively through validated Next.js API Route Handlers
--      using the server-only privileged client (service_role) after verifying
--      auth.getUser(). Explicit table and function privileges are granted to
--      service_role and revoked from PUBLIC, anon, and authenticated.
--   4. Atomic RPC functions handle multi-row/multi-table mutations (planner
--      updates, bill + baseline insertion, and household reset) inside single
--      PostgreSQL transactions.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Shared updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. public.profiles
-- -----------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT 'Household User'
    CHECK (char_length(trim(full_name)) BETWEEN 1 AND 80),
  phone text NULL
    CHECK (phone IS NULL OR phone ~ '^03[0-9]{9}$'),
  meter_number text NULL
    CHECK (meter_number IS NULL OR meter_number ~ '^[0-9]{8}$'),
  lang text NOT NULL DEFAULT 'en'
    CHECK (lang IN ('en', 'ur')),
  onboarded boolean NOT NULL DEFAULT false,
  photo_reminder boolean NOT NULL DEFAULT true,
  warning_200 boolean NOT NULL DEFAULT true,
  dismissed_alerts text[] NOT NULL DEFAULT '{}',
  history jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(history) = 'array'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. public.meter_readings
-- -----------------------------------------------------------------------------
CREATE TABLE public.meter_readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  value integer NOT NULL
    CHECK (value >= 0 AND value <= 99999),
  reading_date timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL
    CHECK (source IN ('photo', 'typed', 'bill')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_meter_readings_user_date
  ON public.meter_readings (user_id, reading_date DESC, created_at DESC);

-- Prevent future dates (PKT calendar & timestamp) and concurrent reading races
CREATE OR REPLACE FUNCTION public.validate_meter_reading()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_prev_value integer;
  v_next_value integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.user_id::text));

  IF NEW.reading_date < timestamptz '2000-01-01T00:00:00Z' THEN
    RAISE EXCEPTION 'Reading date is out of range'
      USING ERRCODE = '22023';
  END IF;

  IF (NEW.reading_date AT TIME ZONE 'Asia/Karachi')::date > (now() AT TIME ZONE 'Asia/Karachi')::date
     OR NEW.reading_date > now() + interval '1 minute' THEN
    RAISE EXCEPTION 'Reading date cannot be in the future'
      USING ERRCODE = '22023';
  END IF;

  SELECT value INTO v_prev_value
  FROM public.meter_readings
  WHERE user_id = NEW.user_id
    AND id IS DISTINCT FROM NEW.id
    AND reading_date <= NEW.reading_date
  ORDER BY reading_date DESC, created_at DESC
  LIMIT 1;

  IF v_prev_value IS NOT NULL AND NEW.value < v_prev_value THEN
    RAISE EXCEPTION 'Meter reading (%) cannot be lower than previous reading (%)', NEW.value, v_prev_value
      USING ERRCODE = '22023';
  END IF;

  SELECT value INTO v_next_value
  FROM public.meter_readings
  WHERE user_id = NEW.user_id
    AND id IS DISTINCT FROM NEW.id
    AND reading_date > NEW.reading_date
  ORDER BY reading_date ASC, created_at ASC
  LIMIT 1;

  IF v_next_value IS NOT NULL AND NEW.value > v_next_value THEN
    RAISE EXCEPTION 'Meter reading (%) cannot exceed later reading (%)', NEW.value, v_next_value
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_meter_reading
  BEFORE INSERT OR UPDATE ON public.meter_readings
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_meter_reading();

-- -----------------------------------------------------------------------------
-- 3. public.bills
-- -----------------------------------------------------------------------------
CREATE TABLE public.bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  billing_month text NOT NULL
    CHECK (char_length(trim(billing_month)) BETWEEN 3 AND 40),
  meter_number text NOT NULL
    CHECK (meter_number ~ '^[0-9]{8}$'),
  previous_reading integer NULL
    CHECK (previous_reading IS NULL OR (previous_reading BETWEEN 0 AND 99999)),
  present_reading integer NOT NULL
    CHECK (present_reading BETWEEN 0 AND 99999),
  reading_date timestamptz NOT NULL,
  period_days integer NOT NULL DEFAULT 30
    CHECK (period_days BETWEEN 1 AND 90),
  charges jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(charges) = 'array'),
  is_complete boolean NOT NULL DEFAULT false,
  checked boolean NOT NULL DEFAULT false,
  check_status text NULL
    CHECK (check_status IS NULL OR check_status IN ('pass', 'fail', 'unknown')),
  discrepancy_units integer NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_bills_reading_order CHECK (
    previous_reading IS NULL OR present_reading >= previous_reading
  )
);

CREATE OR REPLACE FUNCTION public.validate_bill_row()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.reading_date < timestamptz '2000-01-01T00:00:00Z' THEN
    RAISE EXCEPTION 'Bill reading date is out of range'
      USING ERRCODE = '22023';
  END IF;

  IF (NEW.reading_date AT TIME ZONE 'Asia/Karachi')::date > (now() AT TIME ZONE 'Asia/Karachi')::date
     OR NEW.reading_date > now() + interval '1 minute' THEN
    RAISE EXCEPTION 'Bill reading date cannot be in the future'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_bill_row
  BEFORE INSERT OR UPDATE ON public.bills
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_bill_row();

CREATE INDEX idx_bills_user_date
  ON public.bills (user_id, reading_date DESC, created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. public.appliances
-- -----------------------------------------------------------------------------
CREATE TABLE public.appliances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL
    CHECK (type IN ('AC', 'Fan', 'Fridge', 'Motor', 'Iron', 'Lights')),
  label text NOT NULL
    CHECK (char_length(trim(label)) BETWEEN 1 AND 80),
  detail text NOT NULL DEFAULT '1 unit'
    CHECK (char_length(detail) <= 80),
  count integer NOT NULL DEFAULT 1
    CHECK (count BETWEEN 1 AND 50),
  kw numeric(6, 3) NOT NULL
    CHECK (kw > 0 AND kw <= 25),
  hours numeric(4, 1) NOT NULL
    CHECK (hours >= 0 AND hours <= 24),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_appliances_user
  ON public.appliances (user_id, created_at ASC);

-- -----------------------------------------------------------------------------
-- Auth user signup trigger -> provisions empty profile
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
  v_phone text;
  v_lang text;
BEGIN
  v_name := NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '');
  v_phone := NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'phone', '')), '');
  v_lang := CASE
    WHEN (NEW.raw_user_meta_data ->> 'lang') = 'ur' THEN 'ur'
    ELSE 'en'
  END;

  IF v_phone IS NOT NULL AND v_phone !~ '^03[0-9]{9}$' THEN
    v_phone := NULL;
  END IF;

  INSERT INTO public.profiles (id, full_name, phone, lang)
  VALUES (
    NEW.id,
    COALESCE(left(v_name, 80), 'Household User'),
    v_phone,
    v_lang
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Restricted Atomic Server RPCs (EXECUTE granted ONLY to service_role)
-- -----------------------------------------------------------------------------

-- A. Atomic planner batch update with per-item ownership verification
CREATE OR REPLACE FUNCTION public.update_appliance_plan(
  p_user_id uuid,
  p_updates jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item jsonb;
  v_id uuid;
  v_hours numeric;
  v_updated integer;
BEGIN
  IF p_user_id IS NULL OR p_updates IS NULL OR jsonb_typeof(p_updates) <> 'array' THEN
    RAISE EXCEPTION 'Invalid planner payload' USING ERRCODE = '22023';
  END IF;

  IF jsonb_array_length(p_updates) < 1 OR jsonb_array_length(p_updates) > 100 THEN
    RAISE EXCEPTION 'Invalid planner update count' USING ERRCODE = '22023';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_updates)
  LOOP
    v_id := (v_item ->> 'id')::uuid;
    v_hours := round(((v_item ->> 'hours')::numeric) * 2) / 2;

    IF v_hours < 0 OR v_hours > 24 THEN
      RAISE EXCEPTION 'Hours must be between 0 and 24' USING ERRCODE = '22023';
    END IF;

    UPDATE public.appliances
    SET hours = v_hours
    WHERE id = v_id AND user_id = p_user_id;

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated <> 1 THEN
      RAISE EXCEPTION 'Appliance % not owned by user', v_id USING ERRCODE = '42501';
    END IF;
  END LOOP;
END;
$$;

-- B. Atomic bill insertion + consumption baseline establishment (no fabricated fields)
CREATE OR REPLACE FUNCTION public.save_bill_with_baseline(
  p_user_id uuid,
  p_billing_month text,
  p_meter_number text,
  p_previous_reading integer,
  p_present_reading integer,
  p_reading_date timestamptz,
  p_period_days integer,
  p_charges jsonb,
  p_is_complete boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bill public.bills%ROWTYPE;
  v_reading public.meter_readings%ROWTYPE;
  v_existing_reading public.meter_readings%ROWTYPE;
  v_prev_value integer;
  v_next_value integer;
  v_inserted boolean := false;
BEGIN
  INSERT INTO public.bills (
    user_id,
    billing_month,
    meter_number,
    previous_reading,
    present_reading,
    reading_date,
    period_days,
    charges,
    is_complete,
    checked
  )
  VALUES (
    p_user_id,
    p_billing_month,
    p_meter_number,
    p_previous_reading,
    p_present_reading,
    p_reading_date,
    p_period_days,
    COALESCE(p_charges, '[]'::jsonb),
    p_is_complete,
    true
  )
  RETURNING * INTO v_bill;

  SELECT * INTO v_existing_reading
  FROM public.meter_readings
  WHERE user_id = p_user_id
    AND source = 'bill'
    AND value = p_present_reading
    AND reading_date = p_reading_date
  LIMIT 1;

  IF v_existing_reading.id IS NOT NULL THEN
    v_reading := v_existing_reading;
  ELSE
    SELECT value INTO v_prev_value
    FROM public.meter_readings
    WHERE user_id = p_user_id AND reading_date <= p_reading_date
    ORDER BY reading_date DESC, created_at DESC
    LIMIT 1;

    SELECT value INTO v_next_value
    FROM public.meter_readings
    WHERE user_id = p_user_id AND reading_date > p_reading_date
    ORDER BY reading_date ASC, created_at ASC
    LIMIT 1;

    -- Establish consumption baseline when chronologically consistent;
    -- still allow saving an overbilled historical bill without blocking Bill Check.
    IF (v_prev_value IS NULL OR p_present_reading >= v_prev_value)
       AND (v_next_value IS NULL OR p_present_reading <= v_next_value) THEN
      INSERT INTO public.meter_readings (user_id, value, reading_date, source)
      VALUES (p_user_id, p_present_reading, p_reading_date, 'bill')
      RETURNING * INTO v_reading;
      v_inserted := true;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'bill', jsonb_build_object(
      'id', v_bill.id,
      'month', v_bill.billing_month,
      'meterNumber', v_bill.meter_number,
      'previousReading', v_bill.previous_reading,
      'presentReading', v_bill.present_reading,
      'readingDate', v_bill.reading_date,
      'periodDays', v_bill.period_days,
      'charges', v_bill.charges,
      'isComplete', v_bill.is_complete,
      'checked', v_bill.checked,
      'checkStatus', v_bill.check_status,
      'discrepancyUnits', v_bill.discrepancy_units
    ),
    'reading', CASE
      WHEN v_reading.id IS NOT NULL THEN jsonb_build_object(
        'id', v_reading.id,
        'value', v_reading.value,
        'date', v_reading.reading_date,
        'source', v_reading.source
      )
      ELSE NULL
    END,
    'readingInserted', v_inserted
  );
END;
$$;

-- C. Atomic household reset ("Start fresh")
CREATE OR REPLACE FUNCTION public.reset_user_household(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.meter_readings WHERE user_id = p_user_id;
  DELETE FROM public.bills WHERE user_id = p_user_id;
  DELETE FROM public.appliances WHERE user_id = p_user_id;
  UPDATE public.profiles
  SET dismissed_alerts = '{}',
      history = '[]'::jsonb,
      onboarded = true
  WHERE id = p_user_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- Row Level Security & Explicit Least-Privilege Grants
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meter_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appliances ENABLE ROW LEVEL SECURITY;

-- Prevent clients from bypassing server-side validation via Supabase REST API
REVOKE ALL ON public.profiles FROM public, anon, authenticated;
REVOKE ALL ON public.meter_readings FROM public, anon, authenticated;
REVOKE ALL ON public.bills FROM public, anon, authenticated;
REVOKE ALL ON public.appliances FROM public, anon, authenticated;

-- Allow authenticated users to SELECT only their own rows (enforced by RLS)
GRANT SELECT ON public.profiles TO authenticated;
GRANT SELECT ON public.meter_readings TO authenticated;
GRANT SELECT ON public.bills TO authenticated;
GRANT SELECT ON public.appliances TO authenticated;

-- Explicitly grant required table privileges to service_role
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meter_readings TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bills TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.appliances TO service_role;

-- Restrict EXECUTE on all trigger and privileged RPC functions
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_meter_reading() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_bill_row() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_appliance_plan(uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.save_bill_with_baseline(uuid, text, text, integer, integer, timestamptz, integer, jsonb, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reset_user_household(uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.update_appliance_plan(uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.save_bill_with_baseline(uuid, text, text, integer, integer, timestamptz, integer, jsonb, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.reset_user_household(uuid) TO service_role;

CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "meter_readings_select_own"
  ON public.meter_readings FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "bills_select_own"
  ON public.bills FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "appliances_select_own"
  ON public.appliances FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);
