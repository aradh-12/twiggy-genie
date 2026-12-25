CREATE TABLE IF NOT EXISTS restaurants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    cuisine TEXT NOT NULL,
    rating DOUBLE PRECISION,
    is_open BOOLEAN NOT NULL,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION
);

CREATE TABLE IF NOT EXISTS dishes (
    id TEXT PRIMARY KEY,
    restaurant_id TEXT NOT NULL
        REFERENCES restaurants(id),
    name TEXT NOT NULL,
    veg_type TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price >= 0),
    prep_minutes INTEGER NOT NULL CHECK (prep_minutes >= 0),
    spice_level INTEGER,
    allergens TEXT[] NOT NULL DEFAULT '{}',
    jain_friendly BOOLEAN NOT NULL DEFAULT FALSE,
    rating DOUBLE PRECISION
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    city TEXT NOT NULL,
    diet TEXT NOT NULL DEFAULT 'any',
    allergens TEXT[] NOT NULL DEFAULT '{}',
    budget INTEGER CHECK (budget >= 0)
);

CREATE TABLE IF NOT EXISTS carts (
    id TEXT PRIMARY KEY,
    user_id TEXT UNIQUE NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    version INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cart_items (
    cart_id TEXT NOT NULL
        REFERENCES carts(id) ON DELETE CASCADE,
    dish_id TEXT NOT NULL
        REFERENCES dishes(id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (cart_id, dish_id)
);

CREATE INDEX IF NOT EXISTS idx_restaurant_city
ON restaurants(city);

CREATE INDEX IF NOT EXISTS idx_dish_restaurant
ON dishes(restaurant_id);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_session_user
ON sessions(user_id);
CREATE TABLE IF NOT EXISTS addresses (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL
        CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL
        CHECK (longitude BETWEEN -180 AND 180)
);

CREATE INDEX IF NOT EXISTS idx_address_user
ON addresses(user_id);
CREATE TABLE IF NOT EXISTS order_previews (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    cart_id TEXT NOT NULL
        REFERENCES carts(id),
    cart_version INTEGER NOT NULL,
    address_id TEXT NOT NULL
        REFERENCES addresses(id),
    items JSONB NOT NULL,
    subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
    total INTEGER NOT NULL CHECK (total >= 0),
    eta_minutes INTEGER NOT NULL CHECK (eta_minutes >= 0),
    requires_extra_approval BOOLEAN NOT NULL DEFAULT FALSE,
    consumed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    preview_id TEXT UNIQUE NOT NULL
        REFERENCES order_previews(id),
    address_snapshot JSONB NOT NULL,
    subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
    total INTEGER NOT NULL CHECK (total >= 0),
    eta_minutes INTEGER NOT NULL CHECK (eta_minutes >= 0),
    status TEXT NOT NULL DEFAULT 'PLACED'
        CHECK (status IN (
            'PLACED',
            'ACCEPTED',
            'PREPARING',
            'OUT_FOR_DELIVERY',
            'DELIVERED',
            'CANCELLED'
        )),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT
);

CREATE TABLE IF NOT EXISTS order_items (
    order_id TEXT NOT NULL
        REFERENCES orders(id) ON DELETE CASCADE,
    dish_id TEXT NOT NULL
        REFERENCES dishes(id),
    dish_name TEXT NOT NULL,
    restaurant_id TEXT NOT NULL
        REFERENCES restaurants(id),
    unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (order_id, dish_id)
);

CREATE INDEX IF NOT EXISTS idx_preview_user
ON order_previews(user_id);

CREATE INDEX IF NOT EXISTS idx_order_user
ON orders(user_id);
ALTER TABLE users
ADD COLUMN IF NOT EXISTS is_evaluation
BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS order_approvals (
    preview_id TEXT PRIMARY KEY
        REFERENCES order_previews(id) ON DELETE CASCADE,

    user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    token_hash TEXT UNIQUE NOT NULL,

    approved_total INTEGER NOT NULL
        CHECK (approved_total >= 0),

    extra_approved BOOLEAN NOT NULL DEFAULT FALSE,

    consumed BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_messages (
    id BIGSERIAL PRIMARY KEY,
    user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL
        CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_user
ON chat_messages(user_id, id DESC);