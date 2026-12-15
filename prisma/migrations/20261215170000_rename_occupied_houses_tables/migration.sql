-- Rename house_register_entries / register_import_batches to occupied_house_entries / occupied_house_import_batches.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HouseRegisterSource')
     AND NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OccupiedHouseSource') THEN
    ALTER TYPE "HouseRegisterSource" RENAME TO "OccupiedHouseSource";
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'register_import_batches')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'occupied_house_import_batches') THEN
    ALTER TABLE "register_import_batches" RENAME TO "occupied_house_import_batches";
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'house_register_entries')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'occupied_house_entries') THEN
    ALTER TABLE "house_register_entries" RENAME TO "occupied_house_entries";
  END IF;
END $$;
