import _ from 'lodash'
import React, {
  Dispatch,
  FC,
  memo,
  MutableRefObject,
  RefObject,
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
  readonly autoScroll?: boolean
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

const AUTO_SCROLL_EDGE_THRESHOLD = 50
const AUTO_SCROLL_MAX_SPEED = 20
const DRAG_START_THRESHOLD = 10

const getAutoScrollDelta = (cursorPosition: number, min: number, max: number) => {
  const distanceToStart = cursorPosition - min
  const distanceToEnd = max - cursorPosition

  if (distanceToStart < AUTO_SCROLL_EDGE_THRESHOLD) {
    const ratio = 1 - Math.max(0, distanceToStart) / AUTO_SCROLL_EDGE_THRESHOLD
    return -Math.ceil(ratio * AUTO_SCROLL_MAX_SPEED)
  }

  if (distanceToEnd < AUTO_SCROLL_EDGE_THRESHOLD) {
    const ratio = 1 - Math.max(0, distanceToEnd) / AUTO_SCROLL_EDGE_THRESHOLD
    return Math.ceil(ratio * AUTO_SCROLL_MAX_SPEED)
  }

  return 0
}

const getCurrentScroll = (parentElement: HTMLElement | null) => ({
  scrollX: parentElement ? parentElement.scrollLeft : window.scrollX,
  scrollY: parentElement ? parentElement.scrollTop : window.scrollY,
})

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

const updateBoxCurrentPosition = ({
  clientX,
  clientY,
  parentElement,
  scrollRef,
  setBoxInfo,
}: {
  clientX: number
  clientY: number
  parentElement: HTMLElement | null
  scrollRef: RefObject<{ scrollX: number; scrollY: number }>
  setBoxInfo: Dispatch<SetStateAction<SelectionBoxInfo>>
}) => {
  const parentComponentRect = parentElement?.getBoundingClientRect() || { x: 0, y: 0 }
  const scroll = scrollRef.current || { scrollX: 0, scrollY: 0 }

  setBoxInfo((currentBoxInfo) => {
    const newBoxInfo = {
      ...currentBoxInfo,
      currentX: clientX - parentComponentRect.x + scroll.scrollX,
      currentY: clientY - parentComponentRect.y + scroll.scrollY,
    }
    const dragDistance = Math.hypot(newBoxInfo.currentX - newBoxInfo.initialX, newBoxInfo.currentY - newBoxInfo.initialY)

    return {
      ...newBoxInfo,
      isDragging: currentBoxInfo.isDragging || dragDistance > DRAG_START_THRESHOLD,
    }
  })
}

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
    autoScroll = false,
  }) => {
    const [scrollInfo, setScrollInfo] = useState<{ scrollX: number; scrollY: number }>({ scrollX: 0, scrollY: 0 })
    const scrollRef = useRef(scrollInfo)
    const pointerRef = useRef<{ clientX: number; clientY: number }>({ clientX: 0, clientY: 0 })
    const animationFrameRef = useRef<number | null>(null)
    const pointerCaptureRef = useRef<{ element: HTMLElement | null; pointerId: number | null }>({
      element: null,
      pointerId: null,
    })
    const isDraggingRef = useRef(false)
    const handlePointerMoveRef = useRef<(event: PointerEvent) => void>(() => undefined)
    const handlePointerDownRef = useRef<(event: PointerEvent) => void>(() => undefined)
    const handlePointerUpRef = useRef<(event: PointerEvent) => void>(() => undefined)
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
      [parentElement, selectionEnabled, scrollInfo],
    )

    useEffect(() => {
      if (boxInfo.isDragging !== isDragging) setIsDragging(boxInfo.isDragging)
    }, [boxInfo, isDragging, setIsDragging])

    useEffect(() => {
      isDraggingRef.current = boxInfo.isDragging
    }, [boxInfo.isDragging])

    useEffect(() => {
      const scroll = getCurrentScroll(parentElement)
      setScrollInfo(scroll)
      scrollRef.current = scroll
    }, [parentElement])

    const handleMouseMove = useCallback(
      (e: PointerEvent) => {
        pointerRef.current = { clientX: e.clientX, clientY: e.clientY }

        if (isMouseDown.current) {
          updateBoxCurrentPosition({
            clientX: e.clientX,
            clientY: e.clientY,
            parentElement,
            scrollRef,
            setBoxInfo,
          })
        }
      },
      [isMouseDown, parentElement],
    )

    const autoScrollWhileDragging = useCallback(() => {
      if (!autoScroll) {
        return
      }

      if (!isMouseDown.current) {
        return
      }

      if (!isDraggingRef.current) {
        return
      }

      const { clientX, clientY } = pointerRef.current
      const viewport = parentElement?.getBoundingClientRect() || {
        bottom: window.innerHeight,
        left: 0,
        right: window.innerWidth,
        top: 0,
      }

      const deltaX = getAutoScrollDelta(clientX, viewport.left, viewport.right)
      const deltaY = getAutoScrollDelta(clientY, viewport.top, viewport.bottom)

      if (deltaX === 0 && deltaY === 0) {
        return
      }

      if (parentElement) {
        const maxScrollX = Math.max(0, parentElement.scrollWidth - parentElement.clientWidth)
        const maxScrollY = Math.max(0, parentElement.scrollHeight - parentElement.clientHeight)
        const nextScrollX = clamp(parentElement.scrollLeft + deltaX, 0, maxScrollX)
        const nextScrollY = clamp(parentElement.scrollTop + deltaY, 0, maxScrollY)

        if (nextScrollX === parentElement.scrollLeft && nextScrollY === parentElement.scrollTop) {
          return
        }

        parentElement.scrollTo(nextScrollX, nextScrollY)
      } else {
        const maxScrollX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
        const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
        const nextScrollX = clamp(window.scrollX + deltaX, 0, maxScrollX)
        const nextScrollY = clamp(window.scrollY + deltaY, 0, maxScrollY)

        if (nextScrollX === window.scrollX && nextScrollY === window.scrollY) {
          return
        }

        window.scrollTo(nextScrollX, nextScrollY)
      }

      const scroll = getCurrentScroll(parentElement)
      scrollRef.current = scroll
      setScrollInfo(scroll)
      updateBoxCurrentPosition({
        clientX,
        clientY,
        parentElement,
        scrollRef,
        setBoxInfo,
      })
    }, [autoScroll, isMouseDown, parentElement])

    const stopAutoScrollLoop = useCallback(() => {
      if (animationFrameRef.current !== null) {
        window.cancelAnimationFrame(animationFrameRef.current)
        animationFrameRef.current = null
      }
    }, [])

    const startAutoScrollLoop = useCallback(() => {
      if (!autoScroll || animationFrameRef.current !== null) {
        return
      }

      const animate = () => {
        if (!isMouseDown.current) {
          animationFrameRef.current = null
          return
        }

        autoScrollWhileDragging()
        animationFrameRef.current = window.requestAnimationFrame(animate)
      }

      animationFrameRef.current = window.requestAnimationFrame(animate)
    }, [autoScroll, autoScrollWhileDragging, isMouseDown])

    const handleMouseDown = useCallback(
      (e: PointerEvent) => {
        pointerRef.current = { clientX: e.clientX, clientY: e.clientY }

        setBoxInfo((currentBoxInfo) => {
          const parentComponentRect = parentElement?.getBoundingClientRect() || {
            x: 0,
            y: 0,
          }
          const scroll = scrollRef.current || { scrollX: 0, scrollY: 0 }
          const newBoxInfo = {
            ...currentBoxInfo,
            currentX: e.clientX - parentComponentRect.x + scroll.scrollX,
            currentY: e.clientY - parentComponentRect.y + scroll.scrollY,
            initialX: e.clientX - parentComponentRect.x + scroll.scrollX,
            initialY: e.clientY - parentComponentRect.y + scroll.scrollY,
            isDragging: false,
          }
          const canSelect = selectionEnabledComponent(getBoxMeta(newBoxInfo))

          if (canSelect) {
            e.preventDefault()
            isMouseDown.current = true
            const captureElement = e.currentTarget
            if (captureElement instanceof HTMLElement && captureElement.setPointerCapture) {
              try {
                captureElement.setPointerCapture(e.pointerId)
                pointerCaptureRef.current = { element: captureElement, pointerId: e.pointerId }
              } catch {
                pointerCaptureRef.current = { element: null, pointerId: null }
              }
            }
            startAutoScrollLoop()
            return newBoxInfo
          }

          isMouseDown.current = false
          stopAutoScrollLoop()
          return currentBoxInfo
        })
      },
      [isMouseDown, parentElement, selectionEnabledComponent, startAutoScrollLoop, stopAutoScrollLoop],
    )

    const handleMouseUp = useCallback(
      (e: PointerEvent) => {
        if (isDraggingRef.current) {
          e.stopImmediatePropagation()
        }

        isMouseDown.current = false
        stopAutoScrollLoop()
        const { element, pointerId } = pointerCaptureRef.current
        if (element && pointerId !== null && element.hasPointerCapture(pointerId)) {
          try {
            element.releasePointerCapture(pointerId)
          } catch {
            // Ignore release failures from browser edge-cases.
          }
        }
        pointerCaptureRef.current = { element: null, pointerId: null }
        setBoxInfo((currentBoxInfo) => ({
          ...currentBoxInfo,
          initialX: -1,
          initialY: -1,
          isDragging: false,
        }))
      },
      [isMouseDown, stopAutoScrollLoop],
    )

    useEffect(
      () => () => {
        stopAutoScrollLoop()
        const { element, pointerId } = pointerCaptureRef.current
        if (element && pointerId !== null && element.hasPointerCapture(pointerId)) {
          try {
            element.releasePointerCapture(pointerId)
          } catch {
            // Ignore release failures from browser edge-cases.
          }
        }
        pointerCaptureRef.current = { element: null, pointerId: null }
      },
      [stopAutoScrollLoop],
    )

    useEffect(() => {
      handlePointerMoveRef.current = handleMouseMove
      handlePointerDownRef.current = handleMouseDown
      handlePointerUpRef.current = handleMouseUp
    }, [handleMouseDown, handleMouseMove, handleMouseUp])

    useEffect(() => {
      const scrollTarget: HTMLElement | Window = parentElement || window
      const handleScroll = () => {
        const scroll = getCurrentScroll(parentElement)
        scrollRef.current = scroll
        setScrollInfo(scroll)
      }

      scrollTarget.addEventListener('scroll', handleScroll, { passive: true })
      return () => scrollTarget.removeEventListener('scroll', handleScroll)
    }, [parentElement])

    useEffect(() => {
      const wrapperElement: HTMLElement | Window = parentElement || window
      const handlePointerMove = (event: Event) => handlePointerMoveRef.current(event as PointerEvent)
      const handlePointerDown = (event: Event) => handlePointerDownRef.current(event as PointerEvent)
      const handlePointerUp = (event: Event) => handlePointerUpRef.current(event as PointerEvent)

      wrapperElement.addEventListener('pointermove', handlePointerMove)
      wrapperElement.addEventListener('pointerdown', handlePointerDown)
      window.addEventListener('pointerup', handlePointerUp)

      return () => {
        wrapperElement.removeEventListener('pointermove', handlePointerMove)
        wrapperElement.removeEventListener('pointerdown', handlePointerDown)
        window.removeEventListener('pointerup', handlePointerUp)
      }
    }, [parentElement])

    useEffect(() => {
      if (boxInfo.isDragging) {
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
      scrollInfo,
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
