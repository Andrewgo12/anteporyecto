'use client'

import { useMemo, useState } from 'react'
import { ArrowDownUp, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import { EmptyState, StatusBadge } from '@/app/componentes-generales/elementos-vista'

type AdminDataTableProps = {
  columns: string[]
  rows: string[][]
  rowActionLabel?: string
  onRowAction?: (row: string[]) => void
  onRowEdit?: (row: string[]) => void
  onRowDelete?: (row: string[]) => void
  disabled?: boolean
  isLoading?: boolean
}

const statusValues = new Set(['activo', 'activa', 'matriculado', 'exitoso', 'resuelta', 'pendiente', 'en revisión', 'en revision', 'inactivo', 'rechazado', 'ausente', 'borrador', 'mantenimiento', 'programado', 'programada', 'cerrado', 'cerrada', 'finalizada', 'aprobada', 'publicado', 'publicada', 'abierta', 'por revisar', 'respondida', 'en seguimiento', 'vencido', 'pausada'])
const pageSize = 4

export default function AdminDataTable({ columns, rows, rowActionLabel, onRowAction, onRowEdit, onRowDelete, disabled = false, isLoading = false }: AdminDataTableProps) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('Todas')
  const [sortColumn, setSortColumn] = useState<number | null>(null)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(0)
  const lastColumnHasStatuses = rows.length > 0 && rows.every((row) => statusValues.has((row.at(-1) ?? '').toLowerCase()))
  const statuses = lastColumnHasStatuses ? [...new Set(rows.map((row) => row.at(-1) ?? ''))] : []

  const filteredRows = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('es')
    const matchingRows = rows.filter((row) => {
      const matchesQuery = !normalizedQuery || row.some((cell) => cell.toLocaleLowerCase('es').includes(normalizedQuery))
      const matchesStatus = statusFilter === 'Todas' || row.at(-1) === statusFilter
      return matchesQuery && matchesStatus
    })

    if (sortColumn === null) return matchingRows
    return [...matchingRows].sort((first, second) => {
      const comparison = (first[sortColumn] ?? '').localeCompare(second[sortColumn] ?? '', 'es', { numeric: true, sensitivity: 'base' })
      return sortDirection === 'asc' ? comparison : -comparison
    })
  }, [query, rows, sortColumn, sortDirection, statusFilter])

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize))
  const visibleRows = filteredRows.slice(page * pageSize, (page + 1) * pageSize)
  const firstVisibleRow = filteredRows.length === 0 ? 0 : page * pageSize + 1
  const lastVisibleRow = Math.min((page + 1) * pageSize, filteredRows.length)

  function toggleSort(columnIndex: number) {
    if (sortColumn === columnIndex) setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc')
    else {
      setSortColumn(columnIndex)
      setSortDirection('asc')
    }
    setPage(0)
  }

  function exportCsv() {
    const escapeCell = (value: string) => {
      const safeValue = /^[=+@-]/.test(value) ? `'${value}` : value
      return `"${safeValue.replaceAll('"', '""')}"`
    }
    const csv = [columns, ...filteredRows].map((row) => row.map(escapeCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'reporte-aula-plus.csv'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return (
    <section className="admin-table-section" aria-label="Registros">
      <div className="admin-table-toolbar">
        <label className="inline-search">
          <Search size={15} aria-hidden="true" />
          <input
            aria-label="Buscar en los registros"
            placeholder="Buscar en todos los campos"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(0) }}
          />
        </label>
        <div className="admin-table-actions">
          {statuses.length > 1 && (
            <label className="admin-filter-label">
              <span className="sr-only">Filtrar por estado</span>
              <select aria-label="Filtrar por estado" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0) }}>
                <option>Todas</option>
                {statuses.map((status) => <option key={status}>{status}</option>)}
              </select>
            </label>
          )}
          <button className="outline-button" type="button" onClick={exportCsv} disabled={filteredRows.length === 0}>
            <Download size={15} aria-hidden="true" /> Exportar CSV
          </button>
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((column, index) => (
                <th key={column} aria-sort={sortColumn === index ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'}>
                  <button className="admin-table-sort" type="button" onClick={() => toggleSort(index)} aria-label={`Ordenar por ${column}`}>
                    {column}<ArrowDownUp size={12} aria-hidden="true" />
                  </button>
                </th>
              ))}
              {(onRowAction || onRowEdit || onRowDelete) && <th scope="col"><span className="sr-only">Acciones</span></th>}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, rowIndex) => (
              <tr key={`${row[0]}-${rowIndex}`}>
                {row.map((cell, columnIndex) => (
                  <td key={`${columnIndex}-${cell}`}>
                    {columnIndex === row.length - 1 && statusValues.has(cell.toLowerCase())
                      ? <StatusBadge value={cell} />
                      : cell}
                  </td>
                ))}
                {(onRowAction || onRowEdit || onRowDelete) && <td><div className="table-row-actions">{onRowAction && <button className="table-row-action" type="button" onClick={() => onRowAction(row)} disabled={disabled}>{rowActionLabel ?? 'Ver'}</button>}{onRowEdit && <button className="table-row-action" type="button" onClick={() => onRowEdit(row)} aria-label={`Editar ${row[0]}`} disabled={disabled}>Editar</button>}{onRowDelete && <button className="table-row-action danger" type="button" onClick={() => onRowDelete(row)} aria-label={`Eliminar ${row[0]}`} disabled={disabled}>Eliminar</button>}</div></td>}
              </tr>
            ))}
          </tbody>
        </table>
        {visibleRows.length === 0 && (
          <EmptyState
            title={isLoading ? 'Consultando PostgreSQL' : rows.length === 0 ? 'Sin registros en PostgreSQL' : 'No hay resultados'}
            description={isLoading
              ? 'La tabla se actualizará cuando termine la consulta.'
              : rows.length === 0
                ? 'Los datos aparecerán aquí cuando se registren en el sistema.'
                : 'Prueba otra búsqueda o cambia el filtro seleccionado.'}
          />
        )}
      </div>
      <div className="table-footer admin-table-footer">
        <span aria-live="polite">Mostrando {firstVisibleRow}–{lastVisibleRow} de {filteredRows.length} registros</span>
        <div className="admin-pagination" aria-label="Paginación de registros">
          <button type="button" aria-label="Página anterior" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}><ChevronLeft size={16} /></button>
          <span>Página {page + 1} de {pageCount}</span>
          <button type="button" aria-label="Página siguiente" disabled={page + 1 >= pageCount} onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}><ChevronRight size={16} /></button>
        </div>
      </div>
    </section>
  )
}
