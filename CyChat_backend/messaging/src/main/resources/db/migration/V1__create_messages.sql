CREATE TABLE messages
(
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL,
    author_id UUID  NOT NULL,
    content         VARCHAR(2000) NOT NULL CHECK (char_length(content) >= 1),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    idempotency_key VARCHAR(64),
    idempotency_content_hash BYTEA
);
CREATE INDEX idx_messages_channel_created_at_id
    ON messages (channel_id, created_at DESC, id DESC);

CREATE UNIQUE INDEX uq_messages_channel_author_idempotency_key
    ON messages (channel_id, author_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;
