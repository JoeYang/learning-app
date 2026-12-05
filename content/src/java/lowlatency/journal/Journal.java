package lowlatency.journal;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * An append-only journal of commands, in memory, as fixed-size records. A real journal is a file
 * that is flushed, and copied to a second machine, before the command is processed; the shape is
 * the same. Because every record has the same length, record number {@code n} is at byte
 * {@code (n - 1) * RECORD_BYTES}: a replay can start at any sequence with no index.
 *
 * <p>Sequences start at 1. There is no call to change or remove a record.
 */
public final class Journal {
    public static final int RECORD_BYTES = 48;

    public static final int NEW_ORDER = 1;
    public static final int CANCEL = 2;
    public static final int BUY = 0;
    public static final int SELL = 1;

    // snippet:layout
    private static final int SEQ_AT = 0; // int64
    private static final int TIME_AT = 8; // int64, nanoseconds
    private static final int ORDER_ID_AT = 16; // int64
    private static final int PRICE_AT = 24; // int64, ticks
    private static final int QUANTITY_AT = 32; // int32
    private static final int TYPE_AT = 36; // uint8
    private static final int SIDE_AT = 37; // uint8
    // end-snippet:layout

    /** One command. A reader reuses one of these, so that a replay allocates nothing. */
    public static final class Command {
        public long seq;
        public long timeNanos;
        public long orderId;
        public long priceTicks;
        public int quantity;
        public int type;
        public int side;
    }

    /** What a replay does with each command. */
    public interface Handler {
        void onCommand(Command command);
    }

    private final ByteBuffer records;
    private final int capacity;
    private int count;

    public Journal(int capacityRecords) {
        this.capacity = capacityRecords;
        this.records = ByteBuffer.allocate(capacityRecords * RECORD_BYTES).order(ByteOrder.LITTLE_ENDIAN);
    }

    /** The number of records, which is also the last sequence. */
    public int size() {
        return count;
    }

    public long append(int type, int side, long id, long price,
            int qty, long time) {
        if (count == capacity) {
            throw new IllegalStateException("journal full");
        }
        // snippet:append
        int at = count * RECORD_BYTES;
        long seq = ++count;
        records.putLong(at + SEQ_AT, seq);
        records.putLong(at + TIME_AT, time);
        records.putLong(at + ORDER_ID_AT, id);
        records.putLong(at + PRICE_AT, price);
        records.putInt(at + QUANTITY_AT, qty);
        records.put(at + TYPE_AT, (byte) type);
        records.put(at + SIDE_AT, (byte) side);
        // end-snippet:append
        return seq;
    }

    /** Reads record {@code seq} into {@code out}. */
    public void read(long seq, Command out) {
        if (seq < 1 || seq > count) {
            throw new IllegalArgumentException("no record " + seq + ": the journal has " + count);
        }
        int at = Math.toIntExact((seq - 1) * RECORD_BYTES);
        out.seq = records.getLong(at + SEQ_AT);
        out.timeNanos = records.getLong(at + TIME_AT);
        out.orderId = records.getLong(at + ORDER_ID_AT);
        out.priceTicks = records.getLong(at + PRICE_AT);
        out.quantity = records.getInt(at + QUANTITY_AT);
        out.type = records.get(at + TYPE_AT);
        out.side = records.get(at + SIDE_AT);
    }

    // snippet:replay
    public void replay(long fromSeq, Handler handler) {
        Command command = new Command();
        for (long seq = fromSeq; seq <= count; seq++) {
            read(seq, command);
            handler.onCommand(command);
        }
    }
    // end-snippet:replay
}
