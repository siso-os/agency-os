-- Chat 0.2.0: every room sits in a category and the sidebar groups by it: general = everyone, store = one per sales
-- channel or store, team = one per team, automated = where bots post. A room made by POST /rooms without a category
-- is "general". (A database that ran an earlier copy of this file with other ids is mapped by 0004_category_ids.sql.)
ALTER TABLE chat.rooms ADD COLUMN category text NOT NULL DEFAULT 'general'
  CHECK (category IN ('general', 'store', 'team', 'automated'));
