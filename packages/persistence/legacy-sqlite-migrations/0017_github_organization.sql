-- An organization can link one GitHub organization; only admins set it and every member is verified against it.
ALTER TABLE organization ADD COLUMN github_organization TEXT;
