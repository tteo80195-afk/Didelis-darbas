# Priedas F. Duomenų bazė ir API

### F.1 PostgreSQL schema (pradinė)

```sql
-- Naudotojai ir organizacijos
create table org (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('personal','agency','builder','manufacturer')),
  created_at timestamptz not null default now()
);

create table app_user (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references org(id),
  email citext unique not null,
  locale text not null default 'lt',
  region text not null default 'LT',
  created_at timestamptz not null default now()
);

-- Projektai: dokumentas (JSON) + versijos
create table project (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app_user(id),
  title text not null,
  region text not null,
  catalog_version text not null,
  schema_version int not null,
  head_version_id uuid,
  source_url text,                         -- pvz. skelbimo nuoroda
  site_geom geography(Polygon, 4326),       -- sklypo ribos (PostGIS)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table project_version (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references project(id) on delete cascade,
  parent_id uuid references project_version(id),
  variant_name text not null default 'A',
  doc jsonb not null,                       -- Project JSON (6.4)
  doc_hash text not null,
  created_by uuid references app_user(id),
  created_at timestamptz not null default now()
);
create index on project_version (project_id, created_at desc);

-- Dalinimasis
create table project_share (
  project_id uuid references project(id) on delete cascade,
  principal text not null,                  -- user:<id> | link:<token>
  role text not null check (role in ('viewer','commenter','editor')),
  primary key (project_id, principal)
);

-- Katalogas (kompiliuotas, tik skaitymui klientams)
create table catalog_release (
  version text primary key,                 -- pvz. 2027.03.1
  manifest jsonb not null,                  -- klasių sąrašas, CDN keliai
  published_at timestamptz not null default now()
);

-- Gamintojų produktai
create table product (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references org(id),
  class_ref text not null,                  -- pvz. window.frame@3
  sku text not null,
  name jsonb not null,                      -- {lt, en, de}
  props jsonb not null,                     -- fiksuotos / leistinos reikšmės
  assets jsonb not null,                    -- GLB, tekstūros
  regions text[] not null,
  active boolean not null default true,
  unique (org_id, sku)
);

create table price (
  product_id uuid references product(id) on delete cascade,
  region text not null,
  currency text not null,
  unit text not null,                       -- m2, m, pcs
  amount numeric(12,2) not null,
  valid_from date not null,
  primary key (product_id, region, valid_from)
);

-- Generinės vienetinės kainos sąmatai
create table unit_rate (
  class_ref text not null,
  region text not null,
  unit text not null,
  material numeric(12,2) not null,
  labour numeric(12,2) not null,
  waste_pct numeric(5,2) not null default 0,
  valid_from date not null,
  primary key (class_ref, region, valid_from)
);

-- Renderių ir importo darbai
create table job (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('render-still','render-pano','render-video','import-listing','import-plan','import-ifc','export-ifc','export-drawings')),
  project_version_id uuid references project_version(id),
  params jsonb not null,
  status text not null default 'queued',
  result jsonb,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

-- Padengimo testo anotacijos (21 sk.)
create table coverage_listing (
  id text primary key,                      -- pvz. aruodas-2-1800286
  region text not null,
  strata jsonb not null,                    -- laikotarpis, tipas, apskritis
  is_control boolean not null default false
);
create table coverage_element (
  listing_id text references coverage_listing(id) on delete cascade,
  photo int not null,
  element text not null,
  observed text not null,
  match_ref text,
  status text not null check (status in ('exact','approx','missing')),
  critical boolean not null default false,
  catalog_version text not null
);
```

### F.2 API (REST + OpenAPI, tRPC vidiniam UI)

| Metodas ir kelias | Paskirtis |
| --- | --- |
| `GET /v1/catalog/releases/latest` | Naujausia katalogo versija ir CDN manifestas |
| `GET /v1/catalog/classes/{id}` | Klasės aprašas (savybės, reikšmės, taisyklės) – administravimui ir paieškai |
| `GET /v1/catalog/search?q=&region=&period=` | Katalogo paieška (pilnateksčė + vaizdo įterpiniai) |
| `POST /v1/projects` | Naujas projektas (tuščias, iš archetipo ar iš importo rezultato) |
| `GET /v1/projects/{id}` | Projektas su HEAD versija |
| `POST /v1/projects/{id}/versions` | Nauja versija (pilnas dokumentas arba operacijų paketas) |
| `GET /v1/projects/{id}/versions/{vid}/diff/{vid2}` | Versijų skirtumai (renovacijos „prieš / po“) |
| `POST /v1/projects/{id}/share` | Dalinimosi teisės / nuoroda |
| `POST /v1/projects/{id}/quantities` | Kiekiai ir sąmata (region, standartas: lt / din276 / masterformat) |
| `POST /v1/projects/{id}/energy` | Energinis vertinimas |
| `POST /v1/jobs/render` | Renderio užklausa (kamera, raiška, paros metas, sezonas) |
| `POST /v1/jobs/import` | Importas: skelbimo URL / failai / IFC |
| `GET /v1/jobs/{id}` | Darbo būsena ir rezultatas |
| `POST /v1/exports/ifc`, `/drawings`, `/gltf` | Eksportai |
| `POST /v1/vendor/catalog` | Gamintojo katalogo įkėlimas (BMEcat, CSV) |
| `GET /v1/coverage/report?region=` | Padengimo ataskaita (vidinis) |

Realaus laiko bendradarbiavimas: WebSocket kanalas `/v1/projects/{id}/live` su operacijų transliacija (Yjs arba Automerge), serveris saugo periodinius suvestinius dokumentus kaip versijas.

### F.3 Saugojimas

- Tekstūros, 3D modeliai, renderiai – S3 suderinama saugykla + CDN; turinio adresavimas (hash pavadinimai).
- Naudotojų nuotraukos importui – atskiras privatus kibiras, automatinis trynimas po 30 d. (jei nesutikta saugoti).
- Projekto JSON – PostgreSQL jsonb; dideli importuoti IFC failai – S3.
