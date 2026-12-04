import { ChevronRight, ChevronLeft } from "lucide-react";

import { number } from "../lib/format";

const pageSize = 12;

export function Pager({ page, setPage, length, hasMore }: { page: number; setPage: (page: number) => void; length: number; hasMore: boolean }) {
  return <div className="panel-footer pager">
    <span>Showing {number.format(page * pageSize + 1)}–{number.format(page * pageSize + length)}</span>
    <div><button className="icon-button" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft /></button>
      <button className="icon-button" aria-label="Next page" disabled={!hasMore} onClick={() => setPage(page + 1)}><ChevronRight /></button></div>
  </div>;
}
