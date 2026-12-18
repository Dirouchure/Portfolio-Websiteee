CREATE TABLE "portfolio_entries" (
	"collection" text,
	"id" text,
	"data" jsonb NOT NULL,
	"deleted" boolean DEFAULT false NOT NULL,
	CONSTRAINT "portfolio_entries_pkey" PRIMARY KEY("collection","id")
);
