import { DragSelection, SELECTABLE_ITEM_CLASS, useDragSelection } from 'react-drag-selection'

interface GridItemProps {
  i: number
  selected: boolean
}

function GridItem({ i, selected }: GridItemProps) {
  return (
    <div
      className={SELECTABLE_ITEM_CLASS}
      data-selection-id={i}
      style={{
        width: 100,
        height: 100,
        border: '1px solid black',
        background: selected ? '#ff000f' : undefined,
      }}
    >
      {i}
    </div>
  )
}

function App() {
  const { selectionProps, selectedItems, selectionAreaRef } = useDragSelection({
    autoScroll: true,
  })

  return (
    <div
      ref={selectionAreaRef}
      style={{
        width: '100vw',
        height: '100vh',
        border: '1px solid #ccc',
        boxSizing: 'border-box',
        overflow: 'auto',
      }}
    >
      <DragSelection {...selectionProps} />
      <div
        style={{
          position: 'sticky',
          top: 12,
          left: 12,
          width: 'fit-content',
          padding: '8px 10px',
          background: '#fff',
          border: '1px solid #ddd',
          borderRadius: 6,
          fontSize: 14,
          zIndex: 101,
        }}
      >
        Selected count: {selectedItems.length}
      </div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 20,
          padding: 20,
        }}
      >
        {[...Array(300)].map((_, i) => (
          <GridItem key={i} i={i} selected={selectedItems.includes(String(i))} />
        ))}
      </div>
    </div>
  )
}

export default App
