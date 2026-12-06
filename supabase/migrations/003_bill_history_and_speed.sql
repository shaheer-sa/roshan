-- Roshan incremental migration 003: bill usage history, safe usage baseline, faster lookups
-- Run ONCE in the Supabase SQL Editor AFTER 001_initial_schema.sql and 002_meter_consistency.sql.
-- Safe to re-run: every statement is idempotent.
--
-- What it fixes
--   1. Saving a bill now also adds that bill's units to profiles.history (the 12-month Usage chart),
--      in the same transaction as the bill and its baseline reading.
--   2. A bill whose present reading is HIGHER than the household's own meter photo taken within
--      3 days (an overbilled bill) no longer becomes the usage baseline. Before, that wrong reading
--      blocked every later, correct meter photo with "lower than previous reading".
--   3. If the bill has no previous reading, the last bill baseline before it is used.
--   4. Small partial index so the "photo near the bill date" lookup stays instant.

-- ---------------------------------------------------------------------------
-- 1. Replace save_bill_with_baseline with a version that takes the history entry
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.save_bill_with_baseline(uuid, text, text, integer, integer, timestamptz, integer, jsonb, boolean, jsonb);

CREATE OR REPLACE FUNCTION public.save_bill_with_baseline(
  p_user_id uuid,
  p_billing_month text,
  p_meter_number text,
  p_previous_reading integer,
  p_present_reading integer,
  p_reading_date timestamptz,
  p_period_days integer,
  p_charges jsonb,
  p_is_complete boolean,
  p_history_entry jsonb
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
  v_lower_photo boolean := false;
  v_previous integer := p_previous_reading;
  v_inserted boolean := false;
  v_history jsonb;
BEGIN
  -- Lock the profile row: one bill save per user at a time.
  SELECT meter_number, history INTO v_profile_meter, v_history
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
        SELECT 1 FROM public.meter_readings mr
        WHERE mr.user_id = p_user_id AND mr.source = 'bill'
          AND mr.value = b.present_reading AND mr.reading_date = b.reading_date
      )
    ORDER BY b.reading_date DESC, b.created_at DESC
    LIMIT 1;
    v_meter_matches := (v_prior_bill_meter IS NULL OR p_meter_number = v_prior_bill_meter);
  END IF;

  -- Previous reading missing: use the last bill baseline before this bill (same meter only).
  IF v_previous IS NULL AND v_meter_matches THEN
    SELECT value INTO v_previous
    FROM public.meter_readings
    WHERE user_id = p_user_id AND source = 'bill' AND reading_date < p_reading_date
      AND value <= p_present_reading
    ORDER BY reading_date DESC, created_at DESC
    LIMIT 1;
  END IF;

  INSERT INTO public.bills (
    user_id, billing_month, meter_number, previous_reading, present_reading,
    reading_date, period_days, charges, is_complete, checked
  )
  VALUES (
    p_user_id, p_billing_month, p_meter_number, v_previous, p_present_reading,
    p_reading_date, p_period_days, COALESCE(p_charges, '[]'::jsonb),
    COALESCE(p_is_complete, false) OR (v_previous IS NOT NULL AND jsonb_array_length(COALESCE(p_charges, '[]'::jsonb)) > 0),
    true
  )
  RETURNING * INTO v_bill;

  IF v_meter_matches THEN
    SELECT * INTO v_existing_reading
    FROM public.meter_readings
    WHERE user_id = p_user_id AND source = 'bill'
      AND value = p_present_reading AND reading_date = p_reading_date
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

      -- Same rule as the Bill Check: the household's photo NEAREST the bill date (within 3 days)
      -- shows a lower number, so the bill is too high and must not become the usage baseline.
      SELECT (value < p_present_reading) INTO v_lower_photo
      FROM public.meter_readings
      WHERE user_id = p_user_id AND source <> 'bill'
        AND reading_date BETWEEN p_reading_date - interval '3 days' AND p_reading_date + interval '3 days'
      ORDER BY abs(extract(epoch FROM (reading_date - p_reading_date))) ASC, created_at DESC
      LIMIT 1;
      v_lower_photo := COALESCE(v_lower_photo, false);

      IF NOT v_lower_photo
         AND (v_prev_value IS NULL OR p_present_reading >= v_prev_value)
         AND (v_next_value IS NULL OR p_present_reading <= v_next_value) THEN
        INSERT INTO public.meter_readings (user_id, value, reading_date, source)
        VALUES (p_user_id, p_present_reading, p_reading_date, 'bill')
        RETURNING * INTO v_reading;
        v_inserted := true;
      END IF;
    END IF;

    -- Add (or replace) this bill's month in the 12-month usage history.
    IF p_history_entry IS NOT NULL AND jsonb_typeof(p_history_entry) = 'object'
       AND (p_history_entry ->> 'month') IS NOT NULL THEN
      SELECT COALESCE(jsonb_agg(e ORDER BY to_date(e ->> 'month', 'FMMonth YYYY')), '[]'::jsonb)
      INTO v_history
      FROM (
        SELECT e FROM (
          SELECT e FROM jsonb_array_elements(COALESCE(v_history, '[]'::jsonb)) AS e
          WHERE e ->> 'month' IS DISTINCT FROM p_history_entry ->> 'month'
          UNION ALL
          SELECT p_history_entry
        ) all_months
        ORDER BY to_date(e ->> 'month', 'FMMonth YYYY') DESC
        LIMIT 12
      ) last_12;

      UPDATE public.profiles SET history = v_history WHERE id = p_user_id;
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
    'meterMatches', v_meter_matches,
    'history', COALESCE(v_history, '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.save_bill_with_baseline(uuid, text, text, integer, integer, timestamptz, integer, jsonb, boolean, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_bill_with_baseline(uuid, text, text, integer, integer, timestamptz, integer, jsonb, boolean, jsonb) TO service_role;

-- ---------------------------------------------------------------------------
-- 2. Planner hours: keep half-hour steps everywhere (form, planner and database agree)
-- ---------------------------------------------------------------------------
UPDATE public.appliances SET hours = round(hours * 2) / 2 WHERE hours <> round(hours * 2) / 2;

-- ---------------------------------------------------------------------------
-- 3. Faster lookups
-- ---------------------------------------------------------------------------
-- Photo/typed readings near a bill date (Bill Check, baseline rule above).
CREATE INDEX IF NOT EXISTS idx_meter_readings_user_photo_date
  ON public.meter_readings (user_id, reading_date)
  WHERE source <> 'bill';

-- Bill baselines (usage start, previous reading lookup).
CREATE INDEX IF NOT EXISTS idx_meter_readings_user_bill_date
  ON public.meter_readings (user_id, reading_date DESC)
  WHERE source = 'bill';

ANALYZE public.meter_readings;
ANALYZE public.bills;
