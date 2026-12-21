BEGIN;

CREATE TABLE IF NOT EXISTS mesas (
    id SERIAL PRIMARY KEY,
    numero INTEGER NOT NULL UNIQUE,
    activa BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO mesas (numero, activa)
SELECT numero, TRUE
FROM generate_series(1, 10) AS mesas_generadas(numero)
ON CONFLICT (numero) DO NOTHING;

ALTER TABLE pedidos
    ADD COLUMN IF NOT EXISTS mesa_id INTEGER;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint AS fk
        JOIN pg_class AS table_pedidos
          ON table_pedidos.oid = fk.conrelid
        JOIN pg_namespace AS schema_pedidos
          ON schema_pedidos.oid = table_pedidos.relnamespace
        JOIN pg_attribute AS column_mesa
          ON column_mesa.attrelid = table_pedidos.oid
         AND column_mesa.attname = 'mesa_id'
         AND column_mesa.attnum = ANY (fk.conkey)
        JOIN pg_class AS table_mesas
          ON table_mesas.oid = fk.confrelid
        JOIN pg_namespace AS schema_mesas
          ON schema_mesas.oid = table_mesas.relnamespace
        WHERE fk.contype = 'f'
          AND schema_pedidos.nspname = 'public'
          AND table_pedidos.relname = 'pedidos'
          AND schema_mesas.nspname = 'public'
          AND table_mesas.relname = 'mesas'
    ) THEN
        ALTER TABLE pedidos
            ADD CONSTRAINT pedidos_mesa_id_fkey
            FOREIGN KEY (mesa_id) REFERENCES mesas(id);
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_pedidos_mesa_id
    ON pedidos (mesa_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mesas TO origen_app;
GRANT USAGE, SELECT ON SEQUENCE mesas_id_seq TO origen_app;

COMMIT;
