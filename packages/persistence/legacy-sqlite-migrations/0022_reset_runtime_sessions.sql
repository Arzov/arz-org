-- Runtimes such as OpenCode and Claude Code tie a conversation to the folder it started in. Until now every run used a new
-- throwaway folder, so resuming failed. Runs now use one folder per chat session; sessions started the old way are forgotten
-- and the next message starts a fresh runtime session that the app seeds from its own message history.
UPDATE chat_runtime_session SET started = 0, runtime_session_id = NULL, synced_seq = 0;
