-- ============================================================================
-- CINEPHILE BOT — DEVELOPMENT SEED DATA (CLEARLY LABELLED DEMO DATA)
-- Default Market: India | Default City: Hyderabad | Timezone: Asia/Kolkata
-- ============================================================================

INSERT INTO cities (slug, name, state, country, timezone, is_default) VALUES
  ('hyderabad', 'Hyderabad', 'Telangana', 'India', 'Asia/Kolkata', TRUE),
  ('bengaluru', 'Bengaluru', 'Karnataka', 'India', 'Asia/Kolkata', FALSE),
  ('mumbai', 'Mumbai', 'Maharashtra', 'India', 'Asia/Kolkata', FALSE),
  ('chennai', 'Chennai', 'Tamil Nadu', 'India', 'Asia/Kolkata', FALSE),
  ('delhi-ncr', 'Delhi NCR', 'Delhi', 'India', 'Asia/Kolkata', FALSE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO platforms (slug, display_name, official_base_url, is_enabled, is_mock) VALUES
  ('bookmyshow', 'BookMyShow', 'https://in.bookmyshow.com', FALSE, FALSE),
  ('district', 'District by Zomato', 'https://www.district.in', FALSE, FALSE),
  ('mock', 'MockProvider (DEV ONLY)', 'https://demo.cinephilebot.local', FALSE, TRUE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO provider_health (provider_slug, display_name, is_enabled, auth_configured, health_status, rate_limit_rpm) VALUES
  ('bookmyshow', 'BookMyShow', FALSE, FALSE, 'DISABLED', 10),
  ('district', 'District by Zomato', FALSE, FALSE, 'DISABLED', 10),
  ('mock', 'MockProvider (DEV ONLY)', FALSE, TRUE, 'DISABLED', 60)
ON CONFLICT (provider_slug) DO NOTHING;

-- Sample Hyderabad theatres (Development Reference Catalog)
WITH hyd AS (SELECT id FROM cities WHERE slug = 'hyderabad')
INSERT INTO theatres (city_id, slug, name, area, chain, is_demo)
SELECT hyd.id, t.slug, t.name, t.area, t.chain, TRUE
FROM hyd, (VALUES
  ('prasads-multiplex', 'Prasads Multiplex', 'Khairatabad', 'Prasads'),
  ('amb-cinemas-gachibowli', 'AMB Cinemas', 'Gachibowli', 'Asian'),
  ('aaa-cinemas-ameerpet', 'AAA Cinemas', 'Ameerpet', 'Asian'),
  ('pvr-next-galleria-panjagutta', 'PVR: Next Galleria Mall', 'Panjagutta', 'PVR INOX'),
  ('inox-gvk-one-banjara-hills', 'INOX: GVK One', 'Banjara Hills', 'PVR INOX'),
  ('pvr-icon-hitech-city', 'PVR ICON: Hitech City', 'Madhapur', 'PVR INOX')
) AS t(slug, name, area, chain)
ON CONFLICT (slug) DO NOTHING;

-- Sample movies (Development Reference Catalog)
INSERT INTO movies (slug, title, poster_url, release_date, languages, formats, certification, is_demo) VALUES
  ('kalki-2898-ad-part-2', 'Kalki 2898 AD: Part 2', 'https://placehold.co/300x450/0f172a/7c3aed?text=Kalki+2', '2026-12-20', ARRAY['Telugu', 'Hindi', 'Tamil', 'English'], ARRAY['2D', '3D', 'IMAX', '4DX', 'Dolby Cinema'], 'UA', TRUE),
  ('ssmb29-globetrotter', 'SSMB29 (Working Title)', 'https://placehold.co/300x450/0f172a/06b6d4?text=SSMB29', '2027-01-14', ARRAY['Telugu', 'Hindi', 'Tamil', 'Malayalam'], ARRAY['2D', 'IMAX', 'Dolby Cinema'], 'UA', TRUE),
  ('spirit', 'Spirit', 'https://placehold.co/300x450/0f172a/8b5cf6?text=Spirit', '2026-12-25', ARRAY['Telugu', 'Hindi', 'Tamil'], ARRAY['2D', 'IMAX', '4DX'], 'A', TRUE),
  ('interstellar-imax-rerelease', 'Interstellar (IMAX Re-Release)', 'https://placehold.co/300x450/0f172a/22d3ee?text=Interstellar', '2026-12-18', ARRAY['English'], ARRAY['IMAX', '2D'], 'UA', TRUE)
ON CONFLICT (slug) DO NOTHING;
