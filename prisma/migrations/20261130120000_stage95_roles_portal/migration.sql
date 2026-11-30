INSERT INTO "Role" ("id", "code") VALUES (gen_random_uuid(), 'cenzor')
ON CONFLICT ("code") DO NOTHING;

ALTER TABLE "Invitation" ADD COLUMN "environments" "Environment"[] NOT NULL DEFAULT '{}';
ALTER TABLE "PortalMemberLink"
    DROP CONSTRAINT "PortalMemberLink_real_only",
    ALTER COLUMN "environment" DROP DEFAULT;
