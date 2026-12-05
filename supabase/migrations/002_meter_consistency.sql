-- Roshan incremental migration 002: Meter consistency & atomic meter change with reset
-- Execute ONCE in Supabase SQL Editor against the schema created by 001_initial_schema.sql.
-- Do NOT re-run 001_initial_schema.sql against existing tables.

-- 1. Update save_bill_with_baseline so mismatched-meter bills can be saved for Bill Check
--    but NEVER establish a household consumption baseline in meter_readings.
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
  v_profile_meter text;
  v_prior_bill_meter text;
  v_meter_matches boolean := true;
  v_prev_value integer;
  v_next_value integer;
  v_inserted boolean := false;
BEGIN
  SELECT meter_number INTO v_profile_meter
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF v_profile_meter IS NOT NULL AND btrim(v_profile_meter) <> '' THEN
    v_meter_matches := (p_meter_number = v_profile_meter);
  ELSE
    SELECT b.meter_number INTO v_prior_bill_meter
    FROM public.bills b
    WHERE b.user_id = p_user_id
      AND EXISTS (
        SELECT 1
        FROM public.meter_readings mr
        WHERE mr.user_id = p_user_id
          AND mr.source = 'bill'
          AND mr.value = b.present_reading
          AND mr.reading_date = b.reading_date
      )
    ORDER BY b.reading_date DESC, b.created_at DESC
    LIMIT 1;

    v_meter_matches := (v_prior_bill_meter IS NULL OR p_meter_number = v_prior_bill_meter);
  END IF;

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

  IF v_meter_matches THEN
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

      -- Establish consumption baseline only when meter matches and reading order is consistent
      IF (v_prev_value IS NULL OR p_present_reading >= v_prev_value)
         AND (v_next_value IS NULL OR p_present_reading <= v_next_value) THEN
        INSERT INTO public.meter_readings (user_id, value, reading_date, source)
        VALUES (p_user_id, p_present_reading, p_reading_date, 'bill')
        RETURNING * INTO v_reading;
        v_inserted := true;
      END IF;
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
    'readingInserted', v_inserted,
    'meterMatches', v_meter_matches
  );
END;
$$;

-- 2. Restricted atomic RPC for changing registered meter number safely without mixing readings/bills
CREATE OR REPLACE FUNCTION public.change_household_meter_with_reset(
  p_user_id uuid,
  p_new_meter text,
  p_has_full_name boolean DEFAULT false,
  p_full_name text DEFAULT NULL,
  p_has_phone boolean DEFAULT false,
  p_phone text DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_meter text;
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Missing user id' USING ERRCODE = '22023';
  END IF;

  v_clean_meter := NULLIF(btrim(COALESCE(p_new_meter, '')), '');
  IF v_clean_meter IS NOT NULL AND v_clean_meter !~ '^\d{8}$' THEN
    RAISE EXCEPTION 'Invalid meter number' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.meter_readings WHERE user_id = p_user_id;
  DELETE FROM public.bills WHERE user_id = p_user_id;

  UPDATE public.profiles
  SET
    meter_number = v_clean_meter,
    history = '[]'::jsonb,
    full_name = CASE
      WHEN p_has_full_name AND p_full_name IS NOT NULL AND btrim(p_full_name) <> '' THEN left(btrim(p_full_name), 80)
      ELSE full_name
    END,
    phone = CASE
      WHEN p_has_phone THEN NULLIF(btrim(COALESCE(p_phone, '')), '')
      ELSE phone
    END
  WHERE id = p_user_id
  RETURNING * INTO v_profile;

  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = '42501';
  END IF;

  RETURN v_profile;
END;
$$;

-- Enforce least-privilege execution strictly to server-side service_role
REVOKE ALL ON FUNCTION public.save_bill_with_baseline(uuid, text, text, integer, integer, timestamptz, integer, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_bill_with_baseline(uuid, text, text, integer, integer, timestamptz, integer, jsonb, boolean) TO service_role;

REVOKE ALL ON FUNCTION public.change_household_meter_with_reset(uuid, text, boolean, text, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_household_meter_with_reset(uuid, text, boolean, text, boolean, text) TO service_role;
