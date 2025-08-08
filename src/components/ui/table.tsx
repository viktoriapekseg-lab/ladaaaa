import * as React from 'react'
export const Table:React.FC<React.TableHTMLAttributes<HTMLTableElement>>=(p)=> <table className='table' {...p}/>
export const TableHeader:React.FC<React.HTMLAttributes<HTMLTableSectionElement>>=(p)=> <thead {...p}/>
export const TableBody:React.FC<React.HTMLAttributes<HTMLTableSectionElement>>=(p)=> <tbody {...p}/>
export const TableRow:React.FC<React.HTMLAttributes<HTMLTableRowElement>>=(p)=> <tr {...p}/>
export const TableHead:React.FC<React.ThHTMLAttributes<HTMLTableCellElement>>=(p)=> <th {...p}/>
export const TableCell:React.FC<React.TdHTMLAttributes<HTMLTableCellElement>>=(p)=> <td {...p}/>
