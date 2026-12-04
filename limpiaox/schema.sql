-- Ejecutar: psql -U postgres -d limpiaox -f schema.sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE TABLE IF NOT EXISTS usuarios(
  id serial PRIMARY KEY, usuario text UNIQUE NOT NULL, hash text NOT NULL,
  rol text NOT NULL DEFAULT 'autoridad' CHECK (rol IN ('admin','autoridad')));
CREATE TABLE IF NOT EXISTS reportes(
  id serial PRIMARY KEY,
  folio text GENERATED ALWAYS AS ('LMP-'||lpad(id::text,4,'0')) STORED,
  tipo text NOT NULL, colonia text, descripcion text NOT NULL,
  fecha date NOT NULL DEFAULT CURRENT_DATE,
  ubicacion geography(Point,4326) NOT NULL,
  foto text,
  estado text NOT NULL DEFAULT 'Recibido' CHECK (estado IN ('Recibido','En revisión','Programado','Atendido','Rechazado o duplicado')),
  nota text DEFAULT '', fecha_atencion date, creado timestamptz DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_rep_ubic ON reportes USING GIST(ubicacion);
CREATE INDEX IF NOT EXISTS idx_rep_estado ON reportes(estado);
CREATE UNIQUE INDEX IF NOT EXISTS idx_rep_folio ON reportes(folio);
