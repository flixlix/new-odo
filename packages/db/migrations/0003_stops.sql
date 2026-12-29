CREATE TABLE "stop" (
	"kind" text NOT NULL,
	"lat" real NOT NULL,
	"lon" real NOT NULL,
	"name" text
);
--> statement-breakpoint
CREATE INDEX "stop_place_idx" ON "stop" USING btree ("kind","lat","lon");