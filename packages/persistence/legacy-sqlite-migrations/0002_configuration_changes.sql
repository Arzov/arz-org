CREATE TABLE `configuration_change` (
  `key` text PRIMARY KEY NOT NULL,
  `kind` text NOT NULL,
  `from_revision` text NOT NULL,
  `to_revision` text NOT NULL,
  `before_snapshot` text NOT NULL,
  `applied_at` integer NOT NULL
);
