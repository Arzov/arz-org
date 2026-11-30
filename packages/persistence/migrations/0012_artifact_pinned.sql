-- A person can pin an artifact so it is easy to find again: pinned ones are listed first.
ALTER TABLE chat_artifact ADD COLUMN pinned_at timestamptz;
