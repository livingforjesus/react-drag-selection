import _ from 'lodash'
import React, {
  Dispatch,
  FC,
  memo,
  MutableRefObject,
  SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import elementsIntersect from './elementsIntersect'
import { DISABLE_SELECTION_CLASS, SELECTABLE_ITEM_CLASS } from './useDragSelection'

export interface SelectionBoxInfo {
  initialX: number
  initialY: number
  currentX: number
  currentY: number
  isDragging: boolean
}

export interface SelectionBox {
  top: number
  left: number
  width: number
  height: number
}

export interface DragSelectionProps {
  readonly parentElement: HTMLElement | null
  readonly isMouseDown: MutableRefObject<boolean>
  readonly color?: string
  selectedItems: string[]
  isDragging: boolean
  setSelectedItems: Dispatch<SetStateAction<string[]>>
  setIsDragging: Dispatch<SetStateAction<boolean>>
  readonly onSelectionChanged?: (
    selectionBox: SelectionBox,
    selectedItems: string[],
    setSelectedItems: Dispatch<SetStateAction<string[]>>,
  ) => void
  onSelectedItemsChanged?: (selectedItems: string[], setSelectedItems: Dispatch<SetStateAction<string[]>>) => void
  readonly selectionEnabled?: (selectionBox: SelectionBox) => boolean
}

const getBoxMeta = (boxInfo: SelectionBoxInfo) => {
  const width = Math.abs(boxInfo.initialX - boxInfo.currentX)
  const height = Math.abs(boxInfo.initialY - boxInfo.currentY)

  return {
    height,
    left: Math.min(boxInfo.initialX, boxInfo.currentX),
    top: Math.min(boxInfo.initialY, boxInfo.currentY),
    width,
  }
}

const getScrollOffset = (parentElement: HTMLElement | null) => ({
  scrollX: parentElement ? 0 : window.scrollX,
  scrollY: parentElement ? 0 : window.scrollY,
})

export const DragSelection: FC<DragSelectionProps> = memo(
  ({
    isDragging,
    color,
    selectedItems,
    setSelectedItems,
    isMouseDown,
    parentElement,
    setIsDragging,
    onSelectedItemsChanged,
    onSelectionChanged,
    selectionEnabled,
  }) => {
    const pointerPositionRef = useRef<{ clientX: number; clientY: number } | null>(null)
    const [boxInfo, setBoxInfo] = useState<SelectionBoxInfo>({
      currentX: -1,
      currentY: -1,
      initialX: 0,
      initialY: 0,
      isDragging: false,
    })
    const dragBoxData = useMemo(() => getBoxMeta(boxInfo), [boxInfo])
    const selectionEnabledComponent = useCallback(
      (selectionBox: SelectionBox) => {
        const scrollInfo = getScrollOffset(parentElement)
        const selectableElements = (parentElement || document).querySelectorAll(`.${DISABLE_SELECTION_CLASS}`)
        const pointInfo: SelectionBox = {
          height: 0.01,
          left: selectionBox.left,
          top: selectionBox.top,
          width: 0.01,
        }

        for (const item of Array.from(selectableElements)) {
          const { left, top, width, height } = item.getBoundingClientRect()
          const parentRect = parentElement?.getBoundingClientRect() || {
            left: 0,
            top: 0,
          }
          const itemPos = {
            height,
            left: left - parentRect.left + scrollInfo.scrollX,
            top: top - parentRect.top + scrollInfo.scrollY,
            width,
          }

          if (elementsIntersect(itemPos, pointInfo)) {
            return false
          }
        }

        if (selectionEnabled) {
          return selectionEnabled(selectionBox)
        }

        return true
      },
      [parentElement, selectionEnabled],
    )

    useEffect(() => {
      if (boxInfo.isDragging !== isDragging) setIsDragging(boxInfo.isDragging)
    }, [boxInfo, isDragging, setIsDragging])

    const updateDragPosition = useCallback(
      (clientX: number, clientY: number) => {
        const parentComponentRect = parentElement?.getBoundingClientRect() || {
          x: 0,
          y: 0,
        }
        const scrollInfo = getScrollOffset(parentElement)
        setBoxInfo((currentBoxInfo) => {
          const newBoxInfo = {
            ...currentBoxInfo,
            currentX: clientX - parentComponentRect.x + scrollInfo.scrollX,
            currentY: clientY - parentComponentRect.y + scrollInfo.scrollY,
          }
          const data = getBoxMeta(newBoxInfo)

          return {
            ...newBoxInfo,
            isDragging: data.width * data.height > 10,
          }
        })
      },
      [parentElement],
    )

    const handleMouseMove = useCallback(
      (e: MouseEvent) => {
        pointerPositionRef.current = { clientX: e.clientX, clientY: e.clientY }
        if (isMouseDown.current) {
          updateDragPosition(e.clientX, e.clientY)
        }
      },
      [isMouseDown, updateDragPosition],
    )

    const handleMouseDown = useCallback(
      (e: MouseEvent) => {
        setBoxInfo((currentBoxInfo) => {
          const parentComponentRect = parentElement?.getBoundingClientRect() || {
            x: 0,
            y: 0,
          }
          const scrollInfo = getScrollOffset(parentElement)
          const newBoxInfo = {
            ...currentBoxInfo,
            currentX: e.clientX - parentComponentRect.x + scrollInfo.scrollX,
            currentY: e.clientY - parentComponentRect.y + scrollInfo.scrollY,
            initialX: e.clientX - parentComponentRect.x + scrollInfo.scrollX,
            initialY: e.clientY - parentComponentRect.y + scrollInfo.scrollY,
          }
          const canSelect = selectionEnabledComponent(getBoxMeta(newBoxInfo))

          if (canSelect) {
            e.preventDefault()
            isMouseDown.current = true
            return newBoxInfo
          }

          isMouseDown.current = false
          return currentBoxInfo
        })
      },
      [isMouseDown, parentElement, selectionEnabledComponent],
    )

    const handleMouseUp = useCallback(
      (e: PointerEvent) => {
        if (boxInfo.isDragging) {
          e.stopImmediatePropagation()
        }

        isMouseDown.current = false
        setBoxInfo((currentBoxInfo) => ({
          ...currentBoxInfo,
          initialX: -1,
          initialY: -1,
          isDragging: false,
        }))
      },
      [boxInfo.isDragging, isMouseDown],
    )

    useEffect(() => {
      if (parentElement) {
        return
      }
      const handleScroll = () => {
        if (!isMouseDown.current || !pointerPositionRef.current) {
          return
        }

        updateDragPosition(pointerPositionRef.current.clientX, pointerPositionRef.current.clientY)
      }

      window.addEventListener('scroll', handleScroll, { passive: true })
      return () => {
        window.removeEventListener('scroll', handleScroll)
      }
    }, [isMouseDown, parentElement, updateDragPosition])

    useEffect(() => {
      const wrapperElement = (parentElement || window) as HTMLElement

      wrapperElement.addEventListener('pointermove', handleMouseMove)
      wrapperElement.addEventListener('pointerdown', handleMouseDown)
      window.addEventListener('pointerup', handleMouseUp)

      return () => {
        wrapperElement.removeEventListener('pointermove', handleMouseMove)
        wrapperElement.removeEventListener('pointerdown', handleMouseDown)
        window.removeEventListener('pointerup', handleMouseUp)
      }
    }, [boxInfo, handleMouseDown, handleMouseMove, handleMouseUp, parentElement, selectionEnabled, setBoxInfo])

    useEffect(() => {
      if (boxInfo.isDragging) {
        const scrollInfo = getScrollOffset(parentElement)
        const newSelectedItems: string[] = []
        const selectableElements = (parentElement || document).querySelectorAll(`.${SELECTABLE_ITEM_CLASS}`)
        selectableElements.forEach((item) => {
          const { left, top, width, height } = item.getBoundingClientRect()
          const parentRect = parentElement?.getBoundingClientRect() || {
            left: 0,
            top: 0,
          }
          const itemPos = {
            height,
            left: left - parentRect.left + scrollInfo.scrollX,
            top: top - parentRect.top + scrollInfo.scrollY,
            width,
          }

          if (elementsIntersect(itemPos, dragBoxData)) {
            const selectedId = item.getAttribute('data-selection-id')
            if (selectedId) {
              newSelectedItems.push(selectedId)
            }
          }
        })

        if (!_.isEqual(newSelectedItems, selectedItems)) {
          setSelectedItems(newSelectedItems)
          onSelectedItemsChanged?.(newSelectedItems, setSelectedItems)
        }
        onSelectionChanged?.(dragBoxData, newSelectedItems, setSelectedItems)
      }
    }, [
      onSelectionChanged,
      boxInfo,
      dragBoxData,
      parentElement,
      selectedItems,
      setSelectedItems,
      onSelectedItemsChanged,
    ])

    return boxInfo.isDragging ? (
      <div
        style={{
          height: dragBoxData.height,
          left: dragBoxData.left,
          position: 'absolute',
          backgroundColor: color || 'rgba(155, 193, 239, 0.4)',
          top: dragBoxData.top,
          width: dragBoxData.width,
          zIndex: 100,
        }}
      />
    ) : null
  },
)
DragSelection.displayName = 'DragSelection'

export { default as elementsIntersect } from './elementsIntersect'
