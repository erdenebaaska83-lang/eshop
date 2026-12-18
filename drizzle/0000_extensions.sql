-- Trigram matching for Mongolian product search (partial words, typos). Must exist before 0001's gin_trgm_ops index.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
