-- DropForeignKey
ALTER TABLE "tool_calls" DROP CONSTRAINT "tool_calls_tool_id_fkey";

-- AddForeignKey
ALTER TABLE "tool_calls" ADD CONSTRAINT "tool_calls_tool_id_fkey" FOREIGN KEY ("tool_id") REFERENCES "tools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
