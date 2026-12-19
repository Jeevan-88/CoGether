-- Migration 024: Member-card signature (carved pen strokes, normalized points)
ALTER TABLE identity.profiles ADD COLUMN IF NOT EXISTS signature JSONB DEFAULT NULL;
