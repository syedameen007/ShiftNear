import type { Db } from "mongodb";
import type { MongoJobCategory } from "@/lib/mongodb/models";

const seedCategories = [
  ["Restaurant and Hotel", "restaurant-hotel", "Front-of-house, kitchen and hotel shifts.", "utensils"],
  ["Catering and Events", "catering-events", "Event service, setup and catering work.", "party-popper"],
  ["Shamiyana and Weddings", "shamiyana-weddings", "Wedding tent, venue and celebration crews.", "tent"],
  ["Retail and Supermarkets", "retail-supermarkets", "Shop floor, stocking and customer service roles.", "store"],
  ["Warehouse and Logistics", "warehouse-logistics", "Sorting, loading and warehouse shifts.", "warehouse"],
  ["Cleaning and Housekeeping", "cleaning-housekeeping", "Cleaning, housekeeping and facility roles.", "sparkles"],
  ["Construction and General Labour", "construction-labour", "Skilled and general site work.", "hard-hat"],
  ["Office Assistance", "office-assistance", "Reception, office and administrative support.", "briefcase-business"],
  ["Delivery and Packing", "delivery-packing", "Packing, dispatch and local delivery support.", "package-check"],
  ["Café and Bakery", "cafe-bakery", "Café counter, barista and bakery shifts.", "coffee"],
  ["Sales and Customer Support", "sales-customer-support", "Sales, service desk and customer support.", "messages-square"],
  ["Other Local Jobs", "other-local-jobs", "Other flexible work in your neighbourhood.", "map-pin"],
] as const;

export async function seedJobCategories(db: Db) {
  const collection = db.collection<MongoJobCategory>("job_categories");
  const now = new Date().toISOString();
  await collection.bulkWrite(seedCategories.map(([name, slug, description, icon], index) => ({
    updateOne: {
      filter: { slug },
      update: { $setOnInsert: {
        _id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
        id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
        name, slug, description, icon, is_active: true, display_order: index + 1,
        created_at: now, updated_at: now,
      } },
      upsert: true,
    },
  })));
}
