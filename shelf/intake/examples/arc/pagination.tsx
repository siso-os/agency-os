"use client";
import { useState } from "react";
import { Pagination } from "../arc/pagination/pagination";

export function PaginationExample() {
  const [page, setPage] = useState(3);
  return <Pagination page={page} pageCount={12} onPageChange={setPage} />;
}
