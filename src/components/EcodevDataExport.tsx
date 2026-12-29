import { useEffect, useState } from 'react'
import { collection, getDocs, query, where, Timestamp } from 'firebase/firestore'
import styled from 'styled-components'
import { db } from '../firebase'

export interface ExportedAppointment {
  nombre: string
  fecha: string
  estudio: string
}

interface MonthData {
  year: number
  month: number
  appointments: ExportedAppointment[]
}

export default function EcodevDataExport() {
  const [availableMonths, setAvailableMonths] = useState<MonthData[]>([])
  const [selectedMonth, setSelectedMonth] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    loadAvailableMonths()
  }, [])

  const loadAvailableMonths = async () => {
    setLoading(true)
    setError('')
    try {
      const appointmentsRef = collection(db, 'appointments')
      const q = query(appointmentsRef, where('status', '!=', 'deleted'))
      const snapshot = await getDocs(q)

      const monthMap = new Map<string, ExportedAppointment[]>()

      snapshot.docs.forEach((doc) => {
        const data = doc.data()
        const dateStr = data.appointmentDate
        if (!dateStr) return

        const date = new Date(dateStr)
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

        const appointment: ExportedAppointment = {
          nombre: data.patientName || 'N/D',
          fecha: formatDateOnly(dateStr),
          estudio: data.study || 'N/D',
        }

        if (!monthMap.has(monthKey)) {
          monthMap.set(monthKey, [])
        }
        monthMap.get(monthKey)!.push(appointment)
      })

      const months = Array.from(monthMap.entries())
        .sort(([keyA], [keyB]) => keyB.localeCompare(keyA))
        .map(([key, appointments]) => {
          const [year, month] = key.split('-').map(Number)
          return { year, month, appointments }
        })

      setAvailableMonths(months)
      if (months.length > 0) {
        setSelectedMonth(`${months[0].year}-${String(months[0].month).padStart(2, '0')}`)
      }
    } catch (err) {
      setError(`Error cargando datos: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setLoading(false)
    }
  }

  const getSelectedMonthData = (): ExportedAppointment[] => {
    if (!selectedMonth) return []
    const [year, month] = selectedMonth.split('-').map(Number)
    const monthData = availableMonths.find((m) => m.year === year && m.month === month)
    return monthData?.appointments || []
  }

  const exportToJSON = () => {
    const data = getSelectedMonthData()
    if (data.length === 0) {
      alert('No hay datos para exportar en el mes seleccionado')
      return
    }

    const jsonStr = JSON.stringify(data, null, 2)
    downloadFile(jsonStr, `datos_${selectedMonth}.json`, 'application/json')
  }

  const exportToPDF = async () => {
    const data = getSelectedMonthData()
    if (data.length === 0) {
      alert('No hay datos para exportar en el mes seleccionado')
      return
    }

    try {
      const { PDFDocument, rgb } = await import('pdf-lib')

      const pdfDoc = await PDFDocument.create()
      const page = pdfDoc.addPage([612, 792])
      const { height } = page.getSize()

      const title = `Reporte de Datos - ${getMonthName()} ${selectedMonth.split('-')[0]}`
      page.drawText(title, {
        x: 50,
        y: height - 50,
        size: 16,
        color: rgb(0, 0, 0),
      })

      let yPos = height - 100
      const lineHeight = 20
      const columnWidth = 150

      page.drawText('Nombre', { x: 50, y: yPos, size: 10, color: rgb(100, 100, 100) })
      page.drawText('Fecha', { x: 50 + columnWidth, y: yPos, size: 10, color: rgb(100, 100, 100) })
      page.drawText('Estudio', { x: 50 + columnWidth * 2, y: yPos, size: 10, color: rgb(100, 100, 100) })

      yPos -= lineHeight

      data.slice(0, 20).forEach((item) => {
        if (yPos < 50) {
          const newPage = pdfDoc.addPage([612, 792])
          yPos = newPage.getHeight() - 50
        }

        page.drawText(item.nombre.substring(0, 20), { x: 50, y: yPos, size: 9 })
        page.drawText(item.fecha, { x: 50 + columnWidth, y: yPos, size: 9 })
        page.drawText(item.estudio.substring(0, 25), { x: 50 + columnWidth * 2, y: yPos, size: 9 })

        yPos -= lineHeight
      })

      const pdfBytes = await pdfDoc.save()
      const blob = new Blob([pdfBytes], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `datos_${selectedMonth}.pdf`
      link.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      alert(`Error generando PDF: ${err instanceof Error ? err.message : 'Unknown error'}`)
    }
  }

  const exportToCSV = () => {
    const data = getSelectedMonthData()
    if (data.length === 0) {
      alert('No hay datos para exportar en el mes seleccionado')
      return
    }

    const csv = [['Nombre', 'Fecha', 'Estudio'], ...data.map((item) => [item.nombre, item.fecha, item.estudio])].map((row) => row.join(',')).join('\n')

    downloadFile(csv, `datos_${selectedMonth}.csv`, 'text/csv')
  }

  const downloadFile = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    URL.revokeObjectURL(url)
  }

  const getMonthName = (): string => {
    if (!selectedMonth) return ''
    const month = parseInt(selectedMonth.split('-')[1])
    const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
    return monthNames[month - 1]
  }

  const selectedData = getSelectedMonthData()

  return (
    <Container>
      <Header>
        <Title>Gestor de Datos Archivados</Title>
        <Subtitle>Exporta datos por mes para reducir la carga en Firestore</Subtitle>
      </Header>

      <Section>
        <SectionTitle>Seleccionar Mes</SectionTitle>
        <ControlsContainer>
          <SelectInput
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            disabled={loading}
          >
            <option value="">Cargando...</option>
            {availableMonths.map((m) => (
              <option key={`${m.year}-${m.month}`} value={`${m.year}-${String(m.month).padStart(2, '0')}`}>
                {getMonthNameForYear(m.month)} {m.year} ({m.appointments.length} registros)
              </option>
            ))}
          </SelectInput>

          <RefreshButton onClick={loadAvailableMonths} disabled={loading}>
            {loading ? 'Cargando...' : '🔄 Recargar'}
          </RefreshButton>
        </ControlsContainer>

        {error && <ErrorMessage>{error}</ErrorMessage>}
      </Section>

      <Section>
        <SectionTitle>Exportar Datos ({selectedData.length} registros)</SectionTitle>
        <ButtonGroup>
          <ExportButton onClick={exportToJSON} disabled={selectedData.length === 0}>
            📄 JSON
          </ExportButton>
          <ExportButton onClick={exportToCSV} disabled={selectedData.length === 0}>
            📊 CSV/Tabla
          </ExportButton>
          <ExportButton onClick={exportToPDF} disabled={selectedData.length === 0}>
            📑 PDF
          </ExportButton>
        </ButtonGroup>
      </Section>

      {selectedData.length > 0 && (
        <Section>
          <SectionTitle>Vista Previa (primeros 10 registros)</SectionTitle>
          <PreviewTable>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Fecha</th>
                <th>Estudio</th>
              </tr>
            </thead>
            <tbody>
              {selectedData.slice(0, 10).map((item, idx) => (
                <tr key={idx}>
                  <td>{item.nombre}</td>
                  <td>{item.fecha}</td>
                  <td>{item.estudio}</td>
                </tr>
              ))}
            </tbody>
          </PreviewTable>
          {selectedData.length > 10 && <PreviewNote>Mostrando 10 de {selectedData.length} registros</PreviewNote>}
        </Section>
      )}

      <InfoBox>
        <InfoTitle>💡 Próximo paso</InfoTitle>
        <InfoText>Después de exportar, puedes eliminar estos registros de la base de datos principal y transferirlos a una Firebase secundaria para mantener optimizado el rendimiento.</InfoText>
      </InfoBox>
    </Container>
  )
}

function formatDateOnly(dateStr: string): string {
  try {
    const date = new Date(dateStr)
    const day = String(date.getDate()).padStart(2, '0')
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const year = date.getFullYear()
    return `${day}/${month}/${year}`
  } catch {
    return dateStr
  }
}

function getMonthNameForYear(month: number): string {
  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
  return monthNames[month - 1]
}

const Container = styled.div`
  display: grid;
  gap: 24px;
  padding: 24px;
  background: #ffffff;
  border-radius: 12px;
`

const Header = styled.div`
  display: grid;
  gap: 8px;
  border-bottom: 2px solid #f0f4f8;
  padding-bottom: 16px;
`

const Title = styled.h1`
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  color: #1f2937;
`

const Subtitle = styled.p`
  margin: 0;
  font-size: 14px;
  color: #6b7280;
`

const Section = styled.div`
  display: grid;
  gap: 12px;
`

const SectionTitle = styled.h2`
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #374151;
`

const ControlsContainer = styled.div`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  align-items: center;
`

const SelectInput = styled.select`
  padding: 10px 12px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 14px;
  background: white;
  color: #1f2937;
  cursor: pointer;

  &:disabled {
    background: #f3f4f6;
    cursor: not-allowed;
  }

  &:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  }
`

const RefreshButton = styled.button`
  padding: 10px 16px;
  background: #f3f4f6;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;

  &:hover:not(:disabled) {
    background: #e5e7eb;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`

const ButtonGroup = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 12px;
`

const ExportButton = styled.button`
  padding: 12px 16px;
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;

  &:hover:not(:disabled) {
    background: #2563eb;
    box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);
  }

  &:disabled {
    background: #d1d5db;
    cursor: not-allowed;
  }
`

const ErrorMessage = styled.div`
  padding: 12px;
  background: #fee2e2;
  border: 1px solid #fecaca;
  border-radius: 6px;
  color: #991b1b;
  font-size: 14px;
`

const PreviewTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;

  th {
    background: #f9fafb;
    padding: 12px;
    text-align: left;
    font-weight: 600;
    color: #374151;
    border-bottom: 2px solid #e5e7eb;
  }

  td {
    padding: 12px;
    border-bottom: 1px solid #e5e7eb;
    color: #1f2937;
  }

  tr:hover {
    background: #f9fafb;
  }
`

const PreviewNote = styled.p`
  margin: 12px 0 0;
  font-size: 12px;
  color: #6b7280;
  text-align: center;
`

const InfoBox = styled.div`
  padding: 16px;
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  border-radius: 6px;
  display: grid;
  gap: 8px;
`

const InfoTitle = styled.h3`
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: #047857;
`

const InfoText = styled.p`
  margin: 0;
  font-size: 13px;
  color: #065f46;
  line-height: 1.5;
`
