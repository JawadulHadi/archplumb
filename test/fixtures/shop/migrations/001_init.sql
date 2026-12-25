-- initial schema
CREATE TABLE users (
  id uuid PRIMARY KEY,
  email varchar(255) NOT NULL UNIQUE,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "public"."orders" (
  id uuid,
  status text NOT NULL DEFAULT 'new; pending',
  legacy_code text,
  user_id uuid NOT NULL,
  created_at timestamp NOT NULL,
  CONSTRAINT pk_orders PRIMARY KEY (id),
  CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
