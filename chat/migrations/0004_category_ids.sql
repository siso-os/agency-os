-- Category ids are English words: general, store, team, automated. A database that ran the first 0002 holds the
-- earlier Vietnamese ids (chung, cua-hang, nhom, tu-dong); they map one to one, the screen's labels come from its
-- language. On a fresh database this file changes nothing.
ALTER TABLE chat.rooms DROP CONSTRAINT IF EXISTS rooms_category_check;
UPDATE chat.rooms SET category = CASE category
  WHEN 'chung' THEN 'general'
  WHEN 'cua-hang' THEN 'store'
  WHEN 'nhom' THEN 'team'
  WHEN 'tu-dong' THEN 'automated'
  ELSE category END;
ALTER TABLE chat.rooms ALTER COLUMN category SET DEFAULT 'general';
ALTER TABLE chat.rooms ADD CONSTRAINT rooms_category_check CHECK (category IN ('general', 'store', 'team', 'automated'));
