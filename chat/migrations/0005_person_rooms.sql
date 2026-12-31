-- A room for one person and one bot (ChatService.postToPerson), so a bot
-- can write to that person alone (the end-of-day report's reminder in the seller's own chat). person = the host's user
-- id; such a room lets no role in (roles '{}'), so the bridge's check (entitled) lets in that person only, and the
-- relay roster is that person and the bot. Every other room has person NULL and works as before.
ALTER TABLE chat.rooms ADD COLUMN person text CHECK (length(person) BETWEEN 1 AND 128);
-- NULL roles means everyone, and a CHECK passes on NULL: the empty list is spelled out, so a personal room can never
-- be opened to everyone or to a role.
ALTER TABLE chat.rooms ADD CONSTRAINT rooms_person_closed CHECK (person IS NULL OR (roles IS NOT NULL AND cardinality(roles) = 0));
