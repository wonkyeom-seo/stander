create table if not exists users (
  id uuid primary key,
  username varchar(32) not null unique,
  password_hash text not null,
  recovery_email text,
  created_at timestamptz not null default now()
);

create table if not exists projects (
  id uuid primary key,
  owner_id uuid not null references users(id) on delete cascade,
  title varchar(120) not null,
  current_revision integer not null default 0,
  document jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists projects_owner_updated_idx
  on projects (owner_id, updated_at desc);

create table if not exists project_versions (
  id uuid primary key,
  project_id uuid not null references projects(id) on delete cascade,
  owner_id uuid not null references users(id) on delete cascade,
  revision integer not null,
  reason varchar(16) not null,
  document jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists project_versions_project_created_idx
  on project_versions (project_id, created_at desc);
