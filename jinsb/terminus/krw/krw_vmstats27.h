#import <Availability.h>
#import <mach/mach_host.h>

// The iOS 27 kernel (24A446, 24B156) fills 0x1a0 bytes of vm_statistics64 and asks
// for a count of 0x68. SDK 26.x headers still describe the older 248-byte (62-word)
// structure, so a host_statistics64 buffer built there is too small. With such an
// SDK this header gives the 0x1a0-byte buffer (KRWVmStats) and the 0x68 count;
// with an iOS 27 SDK it keeps the SDK's own type and value.
#define KRW_VMSTATS27_SIZE 0x1a0
#define KRW_VMSTATS27_COUNT ((mach_msg_type_number_t)0x68)

#if defined(__IPHONE_OS_VERSION_MAX_ALLOWED) && __IPHONE_OS_VERSION_MAX_ALLOWED < 270000
#define KRW_VMSTATS27_COMPAT 1
#undef HOST_VM_INFO64_COUNT
#define HOST_VM_INFO64_COUNT KRW_VMSTATS27_COUNT
typedef struct { uint8_t bytes[KRW_VMSTATS27_SIZE]; } KRWVmStatistics64_27;
typedef KRWVmStatistics64_27 KRWVmStats;
#else
#define KRW_VMSTATS27_COMPAT 0
typedef vm_statistics64_data_t KRWVmStats;
#endif
