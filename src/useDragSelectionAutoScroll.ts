import { useEffect, useRef } from 'react'

export interface UseDragSelectionAutoScrollProps {
  isDragging: boolean
  parentElement?: HTMLElement | null
  edgeThreshold?: number
  maxStep?: number
  minStep?: number
  axis?: 'x' | 'y' | 'both'
  scrollContainer?: HTMLElement | Window | null
}

const isScrollable = (value: string) => value === 'auto' || value === 'scroll' || value === 'overlay'

const resolveScrollableParent = (node: HTMLElement | null): HTMLElement | null => {
  let parent = node
  while (parent) {
    const styles = window.getComputedStyle(parent)
    const canScrollY = isScrollable(styles.overflowY) && parent.scrollHeight > parent.clientHeight
    const canScrollX = isScrollable(styles.overflowX) && parent.scrollWidth > parent.clientWidth

    if (canScrollY || canScrollX) {
      return parent
    }

    parent = parent.parentElement
  }

  return null
}

const getWindowScrollLimits = () => {
  const scrollingElement = document.scrollingElement || document.documentElement
  return {
    maxX: Math.max(0, scrollingElement.scrollWidth - window.innerWidth),
    maxY: Math.max(0, scrollingElement.scrollHeight - window.innerHeight),
    x: window.scrollX,
    y: window.scrollY,
  }
}

const getStep = (distanceToEdge: number, edgeThreshold: number, minStep: number, maxStep: number) => {
  const ratio = (edgeThreshold - distanceToEdge) / edgeThreshold
  return Math.max(minStep, ratio * maxStep)
}

export default function useDragSelectionAutoScroll({
  isDragging,
  parentElement = null,
  edgeThreshold = 72,
  maxStep = 24,
  minStep = 2,
  axis = 'y',
  scrollContainer,
}: UseDragSelectionAutoScrollProps): void {
  const pointerRef = useRef<{ x: number; y: number } | null>(null)
  const isDraggingRef = useRef(isDragging)
  const scrollContainerRef = useRef<HTMLElement | Window | null>(null)

  useEffect(() => {
    isDraggingRef.current = isDragging
  }, [isDragging])

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      pointerRef.current = { x: event.clientX, y: event.clientY }
    }

    window.addEventListener('pointermove', onPointerMove, { capture: true, passive: true })
    return () => {
      window.removeEventListener('pointermove', onPointerMove, true)
    }
  }, [])

  useEffect(() => {
    scrollContainerRef.current = scrollContainer || resolveScrollableParent(parentElement) || window
  }, [parentElement, scrollContainer])

  useEffect(() => {
    if (!isDragging) {
      return
    }

    let frame = 0

    const tick = () => {
      const pointer = pointerRef.current
      const container = scrollContainerRef.current

      if (pointer && container && isDraggingRef.current) {
        let deltaX = 0
        let deltaY = 0

        if (container === window) {
          const { innerWidth, innerHeight } = window
          const xFromLeft = pointer.x
          const xFromRight = innerWidth - pointer.x
          const yFromTop = pointer.y
          const yFromBottom = innerHeight - pointer.y
          const limits = getWindowScrollLimits()

          if ((axis === 'x' || axis === 'both') && xFromRight < edgeThreshold && limits.x < limits.maxX) {
            deltaX = getStep(xFromRight, edgeThreshold, minStep, maxStep)
          } else if ((axis === 'x' || axis === 'both') && xFromLeft < edgeThreshold && limits.x > 0) {
            deltaX = -getStep(xFromLeft, edgeThreshold, minStep, maxStep)
          }

          if ((axis === 'y' || axis === 'both') && yFromBottom < edgeThreshold && limits.y < limits.maxY) {
            deltaY = getStep(yFromBottom, edgeThreshold, minStep, maxStep)
          } else if ((axis === 'y' || axis === 'both') && yFromTop < edgeThreshold && limits.y > 0) {
            deltaY = -getStep(yFromTop, edgeThreshold, minStep, maxStep)
          }

          if (deltaX !== 0 || deltaY !== 0) {
            window.scrollBy({ left: deltaX, top: deltaY })
          }
        } else {
          const elementContainer = container as HTMLElement
          const rect = elementContainer.getBoundingClientRect()
          const xFromLeft = pointer.x - rect.left
          const xFromRight = rect.right - pointer.x
          const yFromTop = pointer.y - rect.top
          const yFromBottom = rect.bottom - pointer.y
          const maxX = Math.max(0, elementContainer.scrollWidth - elementContainer.clientWidth)
          const maxY = Math.max(0, elementContainer.scrollHeight - elementContainer.clientHeight)

          if (
            (axis === 'x' || axis === 'both') &&
            pointer.x >= rect.left &&
            pointer.x <= rect.right &&
            xFromRight < edgeThreshold &&
            elementContainer.scrollLeft < maxX
          ) {
            deltaX = getStep(xFromRight, edgeThreshold, minStep, maxStep)
          } else if (
            (axis === 'x' || axis === 'both') &&
            pointer.x >= rect.left &&
            pointer.x <= rect.right &&
            xFromLeft < edgeThreshold &&
            elementContainer.scrollLeft > 0
          ) {
            deltaX = -getStep(xFromLeft, edgeThreshold, minStep, maxStep)
          }

          if (
            (axis === 'y' || axis === 'both') &&
            pointer.y >= rect.top &&
            pointer.y <= rect.bottom &&
            yFromBottom < edgeThreshold &&
            elementContainer.scrollTop < maxY
          ) {
            deltaY = getStep(yFromBottom, edgeThreshold, minStep, maxStep)
          } else if (
            (axis === 'y' || axis === 'both') &&
            pointer.y >= rect.top &&
            pointer.y <= rect.bottom &&
            yFromTop < edgeThreshold &&
            elementContainer.scrollTop > 0
          ) {
            deltaY = -getStep(yFromTop, edgeThreshold, minStep, maxStep)
          }

          if (deltaX !== 0 || deltaY !== 0) {
            elementContainer.scrollBy({ left: deltaX, top: deltaY })
          }
        }
      }

      frame = window.requestAnimationFrame(tick)
    }

    frame = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(frame)
    }
  }, [axis, edgeThreshold, isDragging, maxStep, minStep])
}
