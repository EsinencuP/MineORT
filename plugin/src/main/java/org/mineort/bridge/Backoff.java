package org.mineort.bridge;

/** Growing pause between attempts while the site does not answer: 5, 10, 20, 40, then 60 seconds. */
public final class Backoff {
    private static final int FIRST = 5;
    private static final int LONGEST = 60;
    private int next = FIRST;

    public synchronized int failed() {
        int pause = next;
        next = Math.min(LONGEST, next * 2);
        return pause;
    }

    /** Returns true when this success ended a series of failures. */
    public synchronized boolean succeeded() {
        boolean recovered = next != FIRST;
        next = FIRST;
        return recovered;
    }
}
