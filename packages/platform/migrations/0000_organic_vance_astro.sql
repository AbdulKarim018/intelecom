CREATE TABLE `alerts` (
	`id` text PRIMARY KEY NOT NULL,
	`productId` text NOT NULL,
	`variantId` text NOT NULL,
	`previousObservationId` text NOT NULL,
	`observationId` text NOT NULL,
	`oldPrice` text NOT NULL,
	`newPrice` text NOT NULL,
	`currency` text NOT NULL,
	`changePercent` real NOT NULL,
	`threshold` real NOT NULL,
	`createdAt` integer NOT NULL,
	`readAt` integer,
	FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`variantId`) REFERENCES `variants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`previousObservationId`) REFERENCES `observations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`observationId`) REFERENCES `observations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `alert_observation` ON `alerts` (`observationId`);--> statement-breakpoint
CREATE INDEX `alerts_created` ON `alerts` (`createdAt`);--> statement-breakpoint
CREATE TABLE `scrape_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`jobId` text NOT NULL,
	`number` integer NOT NULL,
	`startedAt` integer NOT NULL,
	`finishedAt` integer,
	`stages` text DEFAULT '[]' NOT NULL,
	`error` text,
	FOREIGN KEY (`jobId`) REFERENCES `scrape_jobs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `attempt_job` ON `scrape_attempts` (`jobId`);--> statement-breakpoint
CREATE TABLE `competitors` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`hostname` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`createdAt` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `competitor_hostname` ON `competitors` (`hostname`);--> statement-breakpoint
CREATE TABLE `scrape_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`productId` text NOT NULL,
	`trigger` text NOT NULL,
	`status` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`leaseToken` text,
	`leaseUntil` integer DEFAULT 0 NOT NULL,
	`dispatchAfter` integer DEFAULT 0 NOT NULL,
	`error` text,
	`createdAt` integer NOT NULL,
	`completedAt` integer,
	FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_active_job_per_product` ON `scrape_jobs` (`productId`) WHERE "scrape_jobs"."status" IN ('pending', 'queued', 'processing');--> statement-breakpoint
CREATE INDEX `job_dispatch` ON `scrape_jobs` (`status`,`dispatchAfter`);--> statement-breakpoint
CREATE TABLE `observations` (
	`id` text PRIMARY KEY NOT NULL,
	`variantId` text NOT NULL,
	`jobId` text NOT NULL,
	`observedAt` integer NOT NULL,
	`priceMinor` integer,
	`currency` text,
	`data` text NOT NULL,
	FOREIGN KEY (`variantId`) REFERENCES `variants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`jobId`) REFERENCES `scrape_jobs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `observation_job_variant` ON `observations` (`jobId`,`variantId`);--> statement-breakpoint
CREATE INDEX `variant_history` ON `observations` (`variantId`,`observedAt`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`competitorId` text NOT NULL,
	`url` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`intervalMinutes` integer,
	`alertThreshold` real,
	`nextCheckAt` integer NOT NULL,
	`lastSuccessAt` integer,
	`lastJobId` text,
	`variantCoverage` text DEFAULT 'unknown' NOT NULL,
	`warnings` text DEFAULT '[]' NOT NULL,
	`createdAt` integer NOT NULL,
	FOREIGN KEY (`competitorId`) REFERENCES `competitors`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_url` ON `products` (`url`);--> statement-breakpoint
CREATE INDEX `product_due` ON `products` (`active`,`nextCheckAt`);--> statement-breakpoint
CREATE INDEX `product_competitor` ON `products` (`competitorId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`intervalMinutes` integer DEFAULT 1440 NOT NULL,
	`alertThreshold` real DEFAULT 5 NOT NULL,
	`alertsEnabled` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `variants` (
	`id` text PRIMARY KEY NOT NULL,
	`productId` text NOT NULL,
	`identityKey` text NOT NULL,
	`data` text NOT NULL,
	`latestObservationId` text NOT NULL,
	`lastSeenAt` integer NOT NULL,
	FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `variant_identity` ON `variants` (`productId`,`identityKey`);