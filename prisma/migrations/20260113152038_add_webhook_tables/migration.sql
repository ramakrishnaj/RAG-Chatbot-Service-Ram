-- CreateEnum
CREATE TYPE "WebhookDeliveryStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'RETRYING');

-- CreateTable
CREATE TABLE "webhook_configs" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "chatbot_id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "url" VARCHAR(2048) NOT NULL,
    "method" VARCHAR(10) NOT NULL DEFAULT 'GET',
    "events" JSONB NOT NULL DEFAULT '[]',
    "headers" JSONB NOT NULL DEFAULT '{}',
    "retryConfig" JSONB NOT NULL DEFAULT '{}',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_used_at" TIMESTAMP(3),

    CONSTRAINT "webhook_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_deliveries" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "webhook_config_id" TEXT NOT NULL,
    "chatbot_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "event" VARCHAR(100) NOT NULL,
    "requestUrl" TEXT NOT NULL,
    "requestMethod" VARCHAR(10) NOT NULL,
    "requestHeaders" JSONB NOT NULL DEFAULT '{}',
    "requestBody" JSONB DEFAULT '{}',
    "responseStatus" INTEGER,
    "responseBody" TEXT,
    "responseTime" INTEGER,
    "status" "WebhookDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_attempt_at" TIMESTAMP(3),
    "next_retry_at" TIMESTAMP(3),
    "errorMessage" TEXT,

    CONSTRAINT "webhook_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "webhook_configs_chatbot_id_key" ON "webhook_configs"("chatbot_id");

-- CreateIndex
CREATE INDEX "webhook_configs_chatbot_id_idx" ON "webhook_configs"("chatbot_id");

-- CreateIndex
CREATE INDEX "webhook_configs_enabled_is_active_idx" ON "webhook_configs"("enabled", "is_active");

-- CreateIndex
CREATE INDEX "webhook_deliveries_webhook_config_id_idx" ON "webhook_deliveries"("webhook_config_id");

-- CreateIndex
CREATE INDEX "webhook_deliveries_chatbot_id_event_idx" ON "webhook_deliveries"("chatbot_id", "event");

-- CreateIndex
CREATE INDEX "webhook_deliveries_status_next_retry_at_idx" ON "webhook_deliveries"("status", "next_retry_at");

-- CreateIndex
CREATE INDEX "webhook_deliveries_created_at_idx" ON "webhook_deliveries"("created_at");

-- AddForeignKey
ALTER TABLE "webhook_configs" ADD CONSTRAINT "webhook_configs_chatbot_id_fkey" FOREIGN KEY ("chatbot_id") REFERENCES "chatbots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_webhook_config_id_fkey" FOREIGN KEY ("webhook_config_id") REFERENCES "webhook_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
