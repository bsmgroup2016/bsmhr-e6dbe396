-- AI Brain is not an OCR provider: give it its own category so it never sits in the OCR list.
ALTER TABLE public.api_integrations DROP CONSTRAINT IF EXISTS api_integrations_category_check;
ALTER TABLE public.api_integrations ADD CONSTRAINT api_integrations_category_check
  CHECK (category = ANY (ARRAY['ocr'::text, 'chatbot'::text, 'excel_ai'::text, 'ai_brain'::text]));
UPDATE public.api_integrations SET category = 'ai_brain'
  WHERE category = 'ocr' AND (label = 'AI Brain' OR env_key = 'HR_BRAIN_API_KEY');
