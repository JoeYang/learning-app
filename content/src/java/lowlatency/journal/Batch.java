package lowlatency.journal;

/**
 * When a message counts as safe: after the force that covers it. The journal thread appends what
 * has come, forces once, and only then says how far the disk holds it.
 */
final class Batch {
    private final Segment segment;
    private final Runnable force;
    private long appended;
    private volatile long safe;

    Batch(Segment segment) {
        this(segment, segment::force);
    }

    /** For a test that counts the forces, or lets one fail. */
    Batch(Segment segment, Runnable force) {
        this.segment = segment;
        this.force = force;
    }

    /** Appends one message and returns its number, or -1 when the segment is full. */
    long append(byte[] msg, int n) {
        return segment.append(msg, n) ? ++appended : -1;
    }

    /** One force for everything since the last one. If it fails, nothing more counts as safe. */
    void commit() {
        if (safe != appended) {
            force.run();
            safe = appended;
        }
    }

    /** The number of the last message that a power cut cannot take. Any thread may ask. */
    long safe() {
        return safe;
    }
}
