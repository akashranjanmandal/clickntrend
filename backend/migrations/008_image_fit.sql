-- 008: how an uploaded occasion/recipient image is shown: 'cover' (photo fills the tile) or 'contain' (icon/logo fits inside)
ALTER TABLE occasions ADD COLUMN IF NOT EXISTS image_fit text NOT NULL DEFAULT 'cover';
ALTER TABLE recipients ADD COLUMN IF NOT EXISTS image_fit text NOT NULL DEFAULT 'cover';
