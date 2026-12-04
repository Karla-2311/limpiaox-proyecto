# LimpiOax – Plataforma web de reporte ciudadano de basura
Stack del documento: HTML/CSS/JS + Leaflet/OpenStreetMap · Node.js (Express) · PostgreSQL + PostGIS.

## Requisitos
Node.js 18+, PostgreSQL con PostGIS (en Windows: Stack Builder del instalador de PostgreSQL → Spatial Extensions → PostGIS).

## Pasos
1. `createdb -U postgres limpiaox`  (o créala en pgAdmin)
2. `psql -U postgres -d limpiaox -f schema.sql`
3. Copia `.env.example` a `.env` y pon tu contraseña de PostgreSQL y un JWT_SECRET propio.
4. `npm install`
5. `npm start` → abre http://localhost:3000
6. Panel municipal: usuario `admin`, contraseña `admin123` (cámbiala en `.env` antes del piloto).

## Qué cubre del documento
RF1 reporte con ubicación/tipo/descripción/fecha/foto · RF2 mapa público sin datos personales · RF3 folio y consulta de estado ·
RF4 panel con filtros, cambio de estado y notas · RF5 estadísticas y zonas recurrentes (PostGIS) · RNF2 login con roles (JWT),
contraseñas con hash, validación de datos, aviso de privacidad y cabeceras de seguridad (helmet).
Extra: detecta posibles duplicados (mismo tipo a menos de 30 m).

## Pendiente para producción
HTTPS (Nginx/Caddy o el hosting con certificado), respaldos periódicos de la BD (`pg_dump`, RNF4), límite de reportes por IP y aviso de privacidad formal.
