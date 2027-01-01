package container

import (
	"math/rand/v2"
	"slices"
	"testing"
)

func checkInvariant[T any](t *testing.T, heap *Heap[T]) {
	t.Helper()

	items := heap.Items()
	for i := 1; i < len(items); i++ {
		if heap.less(items[i], items[(i-1)/2]) {
			t.Fatalf("heap property broken at index %d: %v before parent %v", i, items[i], items[(i-1)/2])
		}
	}
}

func TestEmptyHeap(t *testing.T) {
	heap := NewHeap(Less[string])

	if _, ok := heap.Peek(); ok {
		t.Error("Peek reported a root on an empty heap")
	}
	if _, ok := heap.Pop(); ok {
		t.Error("Pop reported a root on an empty heap")
	}

	displaced, ok := heap.Replace("first")
	if ok || displaced != "" {
		t.Errorf(`Replace on an empty heap returned (%q, %t), want ("", false)`, displaced, ok)
	}
	if root, _ := heap.Peek(); root != "first" {
		t.Errorf("Replace on an empty heap left root %q, want it pushed", root)
	}
}

func TestBoundedSmallest(t *testing.T) {
	const k = 16

	random := rand.New(rand.NewPCG(1, 2))
	stream := make([]uint64, 1000)
	for i := range stream {
		stream[i] = random.Uint64()
	}

	heap := HeapFrom(make([]uint64, 0, k), Greater[uint64])
	for _, value := range stream {
		switch root, ok := heap.Peek(); {
		case heap.Len() < k:
			heap.Push(value)
		case ok && value < root:
			heap.Replace(value)
		}
		checkInvariant(t, heap)
	}

	want := slices.Clone(stream)
	slices.Sort(want)

	got := drain(heap)
	slices.Sort(got)

	if !slices.Equal(got, want[:k]) {
		t.Errorf("kept %v, want the %d smallest %v", got, k, want[:k])
	}
}

func TestRandomizedAgainstSort(t *testing.T) {
	random := rand.New(rand.NewPCG(3, 4))

	for range 50 {
		values := make([]int, random.IntN(64))
		for i := range values {
			values[i] = random.IntN(100)
		}

		heap := HeapFrom(slices.Clone(values), Less[int])
		checkInvariant(t, heap)

		want := slices.Clone(values)
		slices.Sort(want)

		if got := drain(heap); !slices.Equal(got, want) {
			t.Fatalf("drained %v, want %v", got, want)
		}
	}
}

func drain[T any](heap *Heap[T]) []T {
	drained := make([]T, 0, heap.Len())
	for {
		root, ok := heap.Pop()
		if !ok {
			return drained
		}
		drained = append(drained, root)
	}
}
