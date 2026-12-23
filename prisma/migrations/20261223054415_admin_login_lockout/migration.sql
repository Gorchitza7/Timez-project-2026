ALTER TABLE public."Admin"
ADD COLUMN "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "lockedUntil" TIMESTAMP(3);

ALTER TABLE public."Admin"
ADD CONSTRAINT "Admin_failedLoginAttempts_check"
CHECK ("failedLoginAttempts" BETWEEN 0 AND 10);
