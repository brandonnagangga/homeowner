"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

export function Pagination({
  className,
  ...props
}: React.ComponentProps<"nav">) {
  return (
    <nav
      role="navigation"
      aria-label="Pagination"
      className={cn("mx-auto flex w-full justify-center", className)}
      {...props}
    />
  );
}

export function PaginationContent({
  className,
  ...props
}: React.ComponentProps<"ul">) {
  return (
    <ul
      className={cn("flex flex-row items-center gap-1", className)}
      {...props}
    />
  );
}

export function PaginationItem({
  className,
  ...props
}: React.ComponentProps<"li">) {
  return <li className={cn("", className)} {...props} />;
}

export function PaginationButton({
  className,
  isActive,
  ...props
}: React.ComponentProps<"button"> & { isActive?: boolean }) {
  return (
    <button
      type="button"
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:pointer-events-none disabled:opacity-45",
        isActive
          ? "border-[#15803D] bg-[#15803D] text-white"
          : "border-[#E5E7EB] bg-white text-[#1F2937] hover:bg-[#F5F8F6]",
        className,
      )}
      {...props}
    />
  );
}

export function PaginationEllipsis({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-9 w-9 items-center justify-center text-[#64748B]",
        className,
      )}
      {...props}
    >
      <MoreHorizontal className="h-4 w-4" />
      <span className="sr-only">More pages</span>
    </span>
  );
}

function getVisiblePages(
  currentPage: number,
  totalPages: number,
): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  if (currentPage > 3) pages.push("ellipsis");
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (currentPage < totalPages - 2) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

export function TablePagination({
  totalItems,
  pageSize = 10,
  currentPage,
  onPageChange,
}: {
  totalItems: number;
  pageSize?: number;
  currentPage: number;
  onPageChange: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  if (totalItems === 0) return null;

  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);
  const visiblePages = getVisiblePages(safePage, totalPages);

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-[#E5E7EB] bg-[#F8FAFC]/60 px-4 py-3 sm:flex-row">
      <p className="text-xs font-medium text-[#64748B]">
        Showing <span className="font-bold text-[#111827]">{startIdx}</span>–
        <span className="font-bold text-[#111827]">{endIdx}</span> of{" "}
        <span className="font-bold text-[#111827]">{totalItems}</span>
      </p>

      {totalPages > 1 ? (
        <Pagination className="mx-0 w-auto">
          <PaginationContent>
            <PaginationItem>
              <PaginationButton
                disabled={safePage <= 1}
                onClick={() => onPageChange(safePage - 1)}
                aria-label="Previous page"
                className="gap-1 px-3"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Previous</span>
              </PaginationButton>
            </PaginationItem>

            {visiblePages.map((item, idx) =>
              item === "ellipsis" ? (
                <PaginationItem key={`el-${idx}`}>
                  <PaginationEllipsis />
                </PaginationItem>
              ) : (
                <PaginationItem key={item}>
                  <PaginationButton
                    isActive={item === safePage}
                    onClick={() => onPageChange(item)}
                  >
                    {item}
                  </PaginationButton>
                </PaginationItem>
              ),
            )}

            <PaginationItem>
              <PaginationButton
                disabled={safePage >= totalPages}
                onClick={() => onPageChange(safePage + 1)}
                aria-label="Next page"
                className="gap-1 px-3"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </PaginationButton>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      ) : null}
    </div>
  );
}
