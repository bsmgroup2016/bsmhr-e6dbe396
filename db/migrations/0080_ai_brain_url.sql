-- Move the AI Brain integration to https://api.bsmengg.com (owner instruction, 28 Nov 2026).
-- Updates whichever historical AI Brain URL is stored; never restores deleted or renamed rows.
UPDATE public.api_integrations
   SET url = 'https://api.bsmengg.com/v1/chat/completions', updated_at = now()
 WHERE category = 'ocr'
   AND url IN (
     'https://hr.seobdshop.com/v1/chat/completions',
     'https://stbd.seobdshop.com/v1/chat/completions'
   );
