ALTER TABLE messages
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(64),
    ADD COLUMN IF NOT EXISTS idempotency_content_hash BYTEA;

CREATE UNIQUE INDEX IF NOT EXISTS uq_messages_channel_author_idempotency_key
    ON messages (channel_id, author_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;
