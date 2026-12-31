-- The chat message the bot posted for an ask's end (the answer, why the run did not finish, or the late notice), so a
-- check can read the reply to that very ask, never the first reply it finds in the room.
ALTER TABLE paperclip.asks ADD COLUMN IF NOT EXISTS answer_message_id text;
