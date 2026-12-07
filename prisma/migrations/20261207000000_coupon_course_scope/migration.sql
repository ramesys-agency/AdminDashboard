-- Optional course scope for coupons (workshop-only codes). Null keeps today's behaviour: valid for every course.
ALTER TABLE "Coupon" ADD COLUMN "courseId" TEXT;

CREATE INDEX "Coupon_courseId_idx" ON "Coupon"("courseId");

ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
