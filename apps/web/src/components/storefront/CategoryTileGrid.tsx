"use client";

import * as React from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { cn } from "@/lib/cn";

export type CategoryGroup = "grocery" | "personal-care" | "home-lifestyle";

export interface CategoryTile {
  id: string;
  label: string;
  hoppCategory: string;
  subCategory?: string;
  group?: CategoryGroup;
  localImage: string;
}

export const CATEGORY_TILES: CategoryTile[] = [
  {
    id: "fruits-vegetables",
    label: "Fruits & Vegetables",
    hoppCategory: "Fruits & Veggies",
    subCategory: "Fresh Vegetables,Fresh Fruits",
    group: "grocery",
    localImage: "/categories/fruits-vegetables.png",
  },
  {
    id: "dairy-bread-eggs",
    label: "Dairy, Bread & Eggs",
    hoppCategory: "Dairy & Bakery",
    subCategory: "Dairy Bread and Eggs",
    group: "grocery",
    localImage: "/categories/dairy-bread-eggs.png",
  },
  {
    id: "atta-rice-oil-dals",
    label: "Atta, Rice, Oil & Dals",
    hoppCategory: "Instant Food",
    subCategory: "Atta Rice and Dal,Oils and Ghee",
    group: "grocery",
    localImage: "/categories/atta-rice-oil-dals.png",
  },
  {
    id: "meats-fish-eggs",
    label: "Meats, Fish & Eggs",
    hoppCategory: "Dairy & Bakery",
    subCategory: "Meat and Seafood",
    group: "grocery",
    localImage: "/categories/meats-fish-eggs.png",
  },
  {
    id: "masala-dry-fruits",
    label: "Masala, Dry Fruits & More",
    hoppCategory: "Fruits & Veggies",
    subCategory: "Masalas,Dry Fruits and Seeds Mix",
    group: "grocery",
    localImage: "/categories/masala-dry-fruits.png",
  },
  {
    id: "breakfast-sauces",
    label: "Breakfast & Sauces",
    hoppCategory: "Instant Food",
    subCategory: "Cereals and Breakfast,Sauces and Spreads",
    group: "grocery",
    localImage: "/categories/breakfast-sauces.png",
  },
  {
    id: "packaged-food",
    label: "Packaged Food",
    hoppCategory: "Instant Food",
    subCategory: "Noodles Pasta Vermicelli",
    group: "grocery",
    localImage: "/categories/packaged-food.png",
  },
  {
    id: "tea-coffee-more",
    label: "Tea, Coffee & More",
    hoppCategory: "Cold Drinks",
    subCategory: "Tea Coffee and Milk Drinks",
    group: "grocery",
    localImage: "/categories/tea-coffee-more.png",
  },
  {
    id: "ice-creams-more",
    label: "Ice Creams & More",
    hoppCategory: "Instant Food",
    subCategory: "Ice Creams and Frozen Desserts",
    group: "grocery",
    localImage: "/categories/ice-creams-more.png",
  },
  {
    id: "frozen-food",
    label: "Frozen Food",
    hoppCategory: "Instant Food",
    subCategory: "Frozen Food",
    group: "grocery",
    localImage: "/categories/frozen-food.png",
  },
  {
    id: "sweet-cravings",
    label: "Sweet Cravings",
    hoppCategory: "Snacks & Munchies",
    subCategory: "Chocolates,Sweet Corner",
    group: "grocery",
    localImage: "/categories/sweet-cravings.png",
  },
  {
    id: "cold-drinks-juices",
    label: "Cold Drinks & Juices",
    hoppCategory: "Cold Drinks",
    subCategory: "Cold Drinks and Juices",
    group: "grocery",
    localImage: "/categories/cold-drinks-juices.png",
  },
  {
    id: "munchies",
    label: "Munchies",
    hoppCategory: "Snacks & Munchies",
    subCategory: "Chips and Namkeens",
    group: "grocery",
    localImage: "/categories/munchies.png",
  },
  {
    id: "biscuits",
    label: "Biscuits",
    hoppCategory: "Snacks & Munchies",
    subCategory: "Biscuits and Cakes",
    group: "grocery",
    localImage: "/categories/biscuits.png",
  },
  {
    id: "apparel-lifestyle",
    label: "Apparel & Lifestyle",
    hoppCategory: "Snacks & Munchies",
    subCategory: "Fashion",
    group: "personal-care",
    localImage: "/categories/apparel-lifestyle.png",
  },
  {
    id: "jewellery",
    label: "Jewellery",
    hoppCategory: "Personal Care",
    subCategory: "Jewellery",
    group: "personal-care",
    localImage: "/categories/jewellery.png",
  },
  {
    id: "beauty-personal-care",
    label: "Beauty & Personal Care",
    hoppCategory: "Personal Care",
    subCategory: "Hair Care,Men's Grooming,OTC & Relief,Vitamins & Supplements,Diapers & Wipes",
    group: "personal-care",
    localImage: "/categories/beauty-personal-care.png",
  },
  {
    id: "skincare",
    label: "Skincare",
    hoppCategory: "Personal Care",
    subCategory: "Skincare",
    group: "personal-care",
    localImage: "/categories/skincare.png",
  },
  {
    id: "makeup-beauty",
    label: "Makeup & Beauty",
    hoppCategory: "Personal Care",
    subCategory: "Makeup",
    group: "personal-care",
    localImage: "/categories/makeup-beauty.png",
  },
  {
    id: "home-and-kitchen",
    label: "Home and Kitchen",
    hoppCategory: "Home & Lifestyle",
    subCategory: "Home and Kitchen",
    group: "home-lifestyle",
    localImage: "/categories/home-and-kitchen.png",
  },
  {
    id: "puja-store",
    label: "Puja Store",
    hoppCategory: "Home & Lifestyle",
    subCategory: "Puja Store",
    group: "home-lifestyle",
    localImage: "/categories/puja-store.png",
  },
  {
    id: "cleaners-and-repellents",
    label: "Cleaners and Repellents",
    hoppCategory: "Personal Care",
    subCategory: "Cleaners and Repellents",
    group: "home-lifestyle",
    localImage: "/categories/cleaners-and-repellents.png",
  },
  {
    id: "toys-and-stationery",
    label: "Toys and Stationery",
    hoppCategory: "Home & Lifestyle",
    subCategory: "Toys and Stationery",
    group: "home-lifestyle",
    localImage: "/categories/toys-and-stationery.png",
  },
  {
    id: "electronics-and-appliances",
    label: "Electronics and Appliances",
    hoppCategory: "Electronics & Appliances",
    subCategory: "Electronics and Appliances",
    group: "home-lifestyle",
    localImage: "/categories/electronics-and-appliances.png",
  },
  {
    id: "fashion",
    label: "Fashion",
    hoppCategory: "Home & Lifestyle",
    subCategory: "Fashion",
    group: "personal-care",
    localImage: "/categories/fashion.png",
  },
  {
    id: "pet-supplies",
    label: "Pet Supplies",
    hoppCategory: "Home & Lifestyle",
    subCategory: "Pet Supplies",
    group: "home-lifestyle",
    localImage: "/categories/pet-supplies.png",
  },
  {
    id: "sports-and-fitness",
    label: "Sports and Fitness",
    hoppCategory: "Home & Lifestyle",
    subCategory: "Sports and Fitness",
    group: "home-lifestyle",
    localImage: "/categories/sports-and-fitness.png",
  },
];

interface CategoryTileGridProps {
  selectedTileId: string;
  onSelect: (tile: CategoryTile) => void;
}

export function CategoryTileGrid({
  selectedTileId,
  onSelect,
}: CategoryTileGridProps) {
  return (
    <div className="grid grid-cols-3 gap-3 md:grid-cols-9">
      {CATEGORY_TILES.map((tile) => {
        const active = selectedTileId === tile.id;
        return (
          <motion.button
            key={tile.id}
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={{ duration: 0.12 }}
            onClick={() => onSelect(tile)}
            className="group min-w-0 text-center leading-none focus:outline-none"
          >
            <div
              className={cn(
                "mb-1.5 overflow-hidden rounded-[12px] border bg-surface-soft transition-colors duration-150",
                active
                  ? "border-2 border-rausch bg-canvas"
                  : "border-transparent group-hover:border-hairline"
              )}
            >
              <Image
                src={tile.localImage}
                alt={tile.label}
                loading="lazy"
                width={100}
                height={100}
                sizes="(max-width: 640px) 22vw, 110px"
                className="aspect-square w-full object-cover"
              />
            </div>
            <h3
              className={cn(
                "line-clamp-2 text-[12px] leading-[1.25]",
                active ? "font-semibold text-rausch" : "font-medium text-ink"
              )}
            >
              {tile.label}
            </h3>
          </motion.button>
        );
      })}
    </div>
  );
}
