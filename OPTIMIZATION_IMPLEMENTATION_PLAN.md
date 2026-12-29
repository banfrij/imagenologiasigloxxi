# 🚀 Plan de Implementación - Optimización Firestore

**Fecha**: 2026-12-28
**Estado**: LISTO PARA IMPLEMENTAR (SIN PRUEBAS)
**Responsable**: Esperar confirmación antes de cualquier cambio

---

## 📌 Resumen Ejecutivo

**Problema**: Cuota Firestore al 100% (73K reads de 50K/día)

**Causa**: AgendaScreen escucha TODOS los documentos de appointments sin filtrar por mes

**Solución**: Implementar filtrado por mes + limit en 3 pantallas

**Ahorro estimado**: 85% (de 73K → ~11K lecturas/día)

**Tiempo de implementación**: 20-30 minutos

---

## 🎯 Cambios Exactos Requeridos

### ARCHIVO 1: `src/screens/AgendaScreen.tsx`

**Línea**: ~310 (donde está `useEffect` con `onSnapshot`)

**ELIMINAR:**
```typescript
const unsubscribeAppointments = onSnapshot(
  collection(db, 'appointments'),  // ❌ Lee TODO
  (snapshot) => {
```

**REEMPLAZAR CON:**
```typescript
const displayMonth = displayingMonth || new Date()
const monthStart = new Date(displayMonth.getFullYear(), displayMonth.getMonth(), 1)
const monthEnd = new Date(displayMonth.getFullYear(), displayMonth.getMonth() + 1, 0, 23, 59, 59)

const unsubscribeAppointments = onSnapshot(
  query(
    collection(db, 'appointments'),
    where('appointmentDate', '>=', monthStart.toISOString()),
    where('appointmentDate', '<=', monthEnd.toISOString())
  ),
  (snapshot) => {
```

**Por qué**: 
- Solo escucha cambios en el mes VISIBLE
- Reduce de 500+ lecturas a ~30-50 lecturas
- Al cambiar mes, actualiza automáticamente el query

---

### ARCHIVO 2: `src/screens/PacientesScreen.tsx`

**Línea**: ~20 (donde está `fetchPatients` function)

**ELIMINAR COMPLETAMENTE:**
```typescript
const fetchPatients = async () => {
  setIsLoading(true)
  try {
    const snapshot = await getDocs(collection(db, 'appointments'))
    const data = snapshot.docs.map((document) => document.data() as PatientRow)
    setRows(data)
  } catch (error) {
    console.error('Error cargando pacientes:', error)
  } finally {
    setIsLoading(false)
  }
}
```

**REEMPLAZAR el useEffect (línea ~35) CON:**
```typescript
useEffect(() => {
  const unsubscribe = onSnapshot(
    query(
      collection(db, 'appointments'),
      orderBy('appointmentDate', 'desc'),
      limit(500)  // Limitar a últimas 500 citas
    ),
    (snapshot) => {
      const data = snapshot.docs.map((document) => document.data() as PatientRow)
      setRows(data)
      setIsLoading(false)
    },
    (error) => {
      console.error('Error sincronizando pacientes:', error)
      setIsLoading(false)
    },
  )

  return () => unsubscribe()
}, [])
```

**Por qué**:
- Elimina `getDocs` duplicado
- Limita a 500 registros (protección)
- Escucha cambios en tiempo real
- Evita lectura de TODOS los 10K+ documentos

**TAMBIÉN CAMBIAR** el botón "Actualizar" (línea ~70):
```typescript
// ANTES:
<RefreshButton type="button" onClick={() => void fetchPatients()}>

// DESPUÉS:
// Eliminar el onClick o hacer que solo recargue filtros locales
<RefreshButton type="button" onClick={() => void setRows([])}>
  // O simplemente remover la funcionalidad de reload manual
```

---

### ARCHIVO 3: `src/components/EcodevDataExport.tsx`

**Línea**: ~25 (en función `loadAvailableMonths`)

**ENCONTRAR:**
```typescript
const appointmentsRef = collection(db, 'appointments')
const q = query(appointmentsRef, where('status', '!=', 'deleted'))
const snapshot = await getDocs(q)
```

**REEMPLAZAR CON:**
```typescript
const appointmentsRef = collection(db, 'appointments')
const q = query(
  appointmentsRef, 
  where('status', '!=', 'deleted'),
  limit(2000)  // Protección para grandes datasets
)
const snapshot = await getDocs(q)
```

**Por qué**:
- Evita accidentales cargas de 100K+ documentos
- Mantiene respuesta rápida
- El componente es solo para ECODEV (uso ocasional)

---

## ✅ Validación Pre-Implementación

Antes de hacer cambios, verifica:

```bash
# 1. Compilación actual
npm run build

# 2. Que estos archivos existen
ls src/screens/AgendaScreen.tsx
ls src/screens/PacientesScreen.tsx  
ls src/components/EcodevDataExport.tsx

# 3. Que HomeScreen tiene la verificación de ECODEV
grep "ecodev@xuegadev.dev" src/screens/HomeScreen.tsx
```

---

## 🔧 Pasos Exactos de Implementación

### Paso 1: Backup
```bash
git status
git add .
git commit -m "backup: Pre-optimization state"
```

### Paso 2: Editar AgendaScreen.tsx
1. Abre `src/screens/AgendaScreen.tsx`
2. Ve a línea ~310 (busca `const unsubscribeAppointments = onSnapshot`)
3. Reemplaza líneas de `collection(db, 'appointments')` con la versión de arriba
4. Importa `where` si no está: agregar a línea 2 (ya debe estar)
5. Guarda

### Paso 3: Editar PacientesScreen.tsx
1. Abre `src/screens/PacientesScreen.tsx`
2. Elimina función `fetchPatients` completa
3. Reemplaza el `useEffect` que tiene `onSnapshot`
4. Importa `orderBy` y `limit` si no están (ya deben estar)
5. Elimina o comenta línea del botón `onClick={() => void fetchPatients()}`
6. Guarda

### Paso 4: Editar EcodevDataExport.tsx
1. Abre `src/components/EcodevDataExport.tsx`
2. Ve a línea ~25 (en `loadAvailableMonths`)
3. Agrega `limit(2000)` al query
4. Guarda

### Paso 5: Verificar
```bash
npm run build
# Si hay errores de compilación, verifica imports
```

### Paso 6: Commit
```bash
git add src/screens/AgendaScreen.tsx src/screens/PacientesScreen.tsx src/components/EcodevDataExport.tsx

git commit -m "perf: Optimize Firestore queries to reduce read quota usage

- AgendaScreen: Filter appointments by visible month
- PacientesScreen: Add limit(500) and remove duplicate getDocs
- EcodevDataExport: Add limit(2000) for safety

Expected: 85% read reduction (73K → ~11K/day)

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"

git push origin main
```

---

## 📊 Impacto Esperado

| Métrica | Antes | Después | Cambio |
|---------|-------|---------|--------|
| Lecturas diarias | 73,000 | ~11,000 | -85% |
| AgendaScreen inicio | 500+ | 30-50 | -90% |
| PacientesScreen | 1,000+ | 500 | -50% |
| Cuota disponible | 0% | 78% | ↗️ |

---

## 🚨 Consideraciones Especiales

### ECODEV Access
- ✓ Acceso verificado en HomeScreen
- ✓ Email correcto: `ecodev@xuegadev.dev`
- ✓ Panel aparecerá cuando el usuario loguee
- ✓ EcodevDataExport usa `limit(2000)` para no sobrecargar

### Importaciones Necesarias
Verificar que estos imports existan en cada archivo:

**AgendaScreen.tsx**:
```typescript
import { where } from 'firebase/firestore'  // Ya debe estar
```

**PacientesScreen.tsx**:
```typescript
import { orderBy, limit } from 'firebase/firestore'  // Agregar si no existe
```

**EcodevDataExport.tsx**:
```typescript
import { limit } from 'firebase/firestore'  // Ya debe estar
```

---

## ⚠️ ADVERTENCIAS

1. **NO HAGAS PRUEBAS EN PRODUCCIÓN** hasta que baje la cuota
2. **NO ELIMINES** localStorage si mantiene datos de respaldo
3. **VERIFICA IMPORTS** antes de compilar
4. **BACKUP** antes de hacer cambios
5. **NO CAMBIES** rutas de colecciones (appointments, etc.)

---

## 📋 Checklist Final

- [ ] Compilación actual sin errores (`npm run build`)
- [ ] Verificados 3 archivos a modificar
- [ ] Git status limpio o backup hecho
- [ ] Cambios listos para copiar-pegar
- [ ] Listo para hacer commit y push
- [ ] Monitorear cuota después del deploy

---

## 🎯 Próximos Pasos (Después de este deploy)

1. **Esperar 24-48 horas** para ver reducción de cuota
2. **Monitorear Firebase Console** diariamente
3. **Si sigue alto**: Revisar ReportesScreen (menos probable)
4. **Si baja**: Celebrar y documentar ahorro

---

**Creado**: 2026-12-28 23:27
**Listo para**: Implementación inmediata
**Estado**: NO INICIADO - Esperando confirmación
