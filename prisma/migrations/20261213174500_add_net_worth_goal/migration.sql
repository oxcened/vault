CREATE TABLE "NetWorthGoal" (
    "createdById" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "target" DECIMAL(38,18) NOT NULL,
    CONSTRAINT "NetWorthGoal_pkey" PRIMARY KEY ("createdById")
);

ALTER TABLE "NetWorthGoal" ADD CONSTRAINT "NetWorthGoal_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
