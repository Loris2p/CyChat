CREATE TABLE users
(
    id           UUID PRIMARY KEY,
    firebase_uid VARCHAR(128) NOT NULL UNIQUE,
    pseudo       VARCHAR(32)  NOT NULL UNIQUE,
    avatar_url   TEXT,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE TABLE servers
(
    id          UUID PRIMARY KEY,
    name        VARCHAR(50) NOT NULL,
    invite_code VARCHAR(32) NOT NULL UNIQUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE channels
(
    id          UUID PRIMARY KEY,
    name        VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    server_id UUID NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
    UNIQUE (server_id, name)
);
CREATE TABLE members
(
    server_id  UUID        NOT NULL REFERENCES servers (id) ON DELETE CASCADE,
    user_id  UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role       VARCHAR(16) NOT NULL CHECK ( role IN ('ADMIN', 'MEMBER') ),
    joined_at TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    PRIMARY KEY (server_id, user_id)
);
CREATE INDEX idx_channels_server_id ON channels(server_id);
CREATE INDEX idx_members_user_id ON members(user_id);
