//  ViewController.m - the "Log" tab: a log view and two actions. (The tweaks and their settings: PrefsUI.m.)
//  Launch arguments for unattended runs: "inject", "ktest" (kernel read/write self test), "respring".
#include <stdatomic.h>
#include <sys/mount.h>
#import "ViewController.h"
#import "Inject.h"
#import "KeepRunning.h"
#import "Resident.h"
#import "Prefs.h"
#import "Sources.h"
#import "Theme.h"

#import "Kernel.h"
extern int inject_bootstrap(void);  // Inject.m
#import "Bridge.h"
#import "LastCall.h"
#import "Sources.h"
#include <fcntl.h>
#include <mach/mach.h>
#include <objc/message.h>
extern int g_inj_local; extern int inject_local(void); extern int g_inj_ready; extern uint64_t g_inj_sbpid; extern void rl_selftest(void);
static void inject_hook(void) { int r = inject_bootstrap(); app_log(r == 2 ? "[INJ] RESULT: target threads armed" : r ? "[INJ] RESULT: bootstrap failed" : "[INJ] RESULT: SpringBoard call channel ready"); }

#include <pthread.h>
#include <sys/stat.h>
#include <sys/sysctl.h>
#define LOG_MAX 4000000
NSString *const AppLogDidChange = @"AppLogDidChange";
static NSMutableString *gLog; static FILE *gLogFile;
static NSString *Docs(void) { return NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES).firstObject; }
void app_log(const char *line) {
    static dispatch_once_t once; dispatch_once(&once, ^{ gLog = [NSMutableString string]; });
    static pthread_mutex_t fl = PTHREAD_MUTEX_INITIALIZER; pthread_mutex_lock(&fl);
    if (gLogFile && ftell(gLogFile) > LOG_MAX) { fclose(gLogFile); gLogFile = NULL; }
    if (!gLogFile) {        // a log that has grown too large becomes jinsb_log_old.txt, in place of the one before it
        NSString *f = [Docs() stringByAppendingPathComponent:@"jinsb_log.txt"]; struct stat st;
        if (!stat(f.fileSystemRepresentation, &st) && st.st_size > LOG_MAX) rename(f.fileSystemRepresentation, [Docs() stringByAppendingPathComponent:@"jinsb_log_old.txt"].fileSystemRepresentation);
        gLogFile = fopen(f.fileSystemRepresentation, "a"); if (gLogFile) fseek(gLogFile, 0, SEEK_END); }
    // lines of the injection are forced to disk: after a kernel panic they are the only record of how far it got
    if (gLogFile) {         // the time, once a minute, on a line of its own
        time_t now = time(NULL); static _Atomic long last; long m = now / 60;
        if (atomic_exchange(&last, m) != m) { struct tm tm; localtime_r(&now, &tm); char t[48]; strftime(t, sizeof t, "[TIME] %Y-%m-%d %H:%M", &tm); fprintf(gLogFile, "%s\n", t); } }
    if (gLogFile) { fprintf(gLogFile, "%s\n", line); fflush(gLogFile); if (!strncmp(line, "[INJ]", 5) || !strncmp(line, "[HOOK]", 6) || !strncmp(line, "[K]", 3) || !strncmp(line, "===", 3)) fcntl(fileno(gLogFile), F_FULLFSYNC); }
    pthread_mutex_unlock(&fl);
    NSLog(@"[jinsb] %s", line);
    NSString *s = [NSString stringWithUTF8String:line] ?: @"(non-utf8 line)";
    @synchronized (gLog) { [gLog appendFormat:@"%@\n", s]; if (gLog.length > 1500000) [gLog deleteCharactersInRange:NSMakeRange(0, 500000)]; }
    dispatch_async(dispatch_get_main_queue(), ^{ [NSNotificationCenter.defaultCenter postNotificationName:AppLogDidChange object:nil]; });
}
NSString *app_log_text(void) { if (!gLog) return @""; @synchronized (gLog) { return [gLog copy]; } }

// The copies of models that sessions of earlier versions left in the ANE service's storage (#68): no app may open that
// folder, but iOS has a daily job that deletes every copy whose original is gone, and SpringBoard may start it at any
// time. The job looks at everything first and deletes after that: minutes, when there is a lot.
NSString *clean_old_models(void) {        // nil: started
    if (!g_rl_ready) return T(@"Tap Inject first: SpringBoard starts the cleanup.");
    @try { id cls = (id)rl_getClass("_DASScheduler"); SEL shared = NSSelectorFromString(@"sharedScheduler"), run = NSSelectorFromString(@"forceRunActivities:");
        id das = [cls respondsToSelector:shared] ? ((id (*)(id, SEL))objc_msgSend)(cls, shared) : nil;
        if (![das respondsToSelector:run]) return T(@"This iOS version has no such cleanup.");
        ((void (*)(id, SEL, id))objc_msgSend)(das, run, @[@"com.apple.aned.danglingModelsGC"]);
    } @catch (id e) { return [e description]; }
    app_log("[CLEAN] iOS was asked to delete the old model copies. It does that by itself in the background and says nothing; copies younger than a day are kept.");
    // what can be seen from here: the free space
    struct statfs f; statfs(NSHomeDirectory().fileSystemRepresentation, &f); int64_t before = (int64_t)f.f_bavail * f.f_bsize;
    for (NSNumber *m in @[@1, @3, @5, @10]) dispatch_after(dispatch_time(DISPATCH_TIME_NOW, m.intValue * 60 * NSEC_PER_SEC), dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
        struct statfs n; statfs(NSHomeDirectory().fileSystemRepresentation, &n); int64_t now = (int64_t)n.f_bavail * n.f_bsize;
        rl_log(@"[CLEAN] after %d min: %.2f GB free, %+.2f GB since the start", m.intValue, now / 1e9, (now - before) / 1e9); });
    return nil;
}

@implementation ViewController
@end

// Two options the user can turn on: inject as soon as jinsb opens, and go to the Home Screen once the tweaks are in.
static NSString *const kInjectOnLaunch = @"injectOnLaunch";
static NSString *const kReturnHome = @"returnToHomeScreen";
// Set while an injection is in flight and for a minute after it; a relaunch that still sees it was a respring or a crash,
// so inject-on-launch waits for the user instead of walking into the same failure again.
static NSString *const kUnsettled = @"injectUnsettled";
static BOOL pref_on(NSString *key) { return [NSUserDefaults.standardUserDefaults boolForKey:key]; }
static void set_pref(NSString *key, BOOL on) { [NSUserDefaults.standardUserDefaults setBool:on forKey:key]; CFPreferencesAppSynchronize(kCFPreferencesCurrentApplication); }
static void settled(void) { set_pref(kUnsettled, NO); keep_settled(); }
static BOOL g_unasked;       // the injection that begins now was started by KeepRunning.m

// What a report needs and people forget to say: the device, its iOS build, the tweaks from sources with their versions.
static void log_device(void) {
    char model[32] = {0}, build[32] = {0}; size_t n = sizeof model - 1; sysctlbyname("hw.machine", model, &n, NULL, 0); n = sizeof build - 1; sysctlbyname("kern.osversion", build, &n, NULL, 0);
    NSMutableArray *a = [NSMutableArray array]; for (NSDictionary *p in sources_installed()) [a addObject:[NSString stringWithFormat:@"%@ %@%@", p[@"id"], p[@"version"] ?: @"?", rl_tweak_on(p[@"id"]) ? @"" : @" (off)"]];
    rl_log(@"[INFO] %s, iOS %@ (%s)", model, UIDevice.currentDevice.systemVersion, build);
    rl_log(@"[INFO] from sources: %@", a.count ? [a componentsJoinedByString:@", "] : @"none");
}

@interface MainViewController () <UITextViewDelegate>
@property (nonatomic, assign) BOOL reading;         // the user has scrolled up in the log: it stays where it is
@end
@interface JinsbSettingsViewController : UITableViewController
@end
@implementation JinsbSettingsViewController
- (instancetype)init { return [super initWithStyle:UITableViewStyleInsetGrouped]; }
- (void)viewDidLoad { [super viewDidLoad]; self.title = T(@"Settings");
    [NSNotificationCenter.defaultCenter addObserver:self.tableView selector:@selector(reloadData) name:UIApplicationBackgroundRefreshStatusDidChangeNotification object:nil]; }
- (NSInteger)numberOfSectionsInTableView:(UITableView *)tv { return 3; }
- (NSInteger)tableView:(UITableView *)tv numberOfRowsInSection:(NSInteger)s { return s == 2 ? 1 : s ? 3 : 2; }
- (NSString *)tableView:(UITableView *)tv titleForHeaderInSection:(NSInteger)s { return s == 2 ? T(@"Tweaks from sources") : s ? T(@"Keep running") : nil; }
- (NSString *)tableView:(UITableView *)tv titleForFooterInSection:(NSInteger)s {
    if (s == 2) return T(@"These tweaks are scripts. Once started they live in SpringBoard, or in the app they are for, and go on when jinsb is closed. They end with a respring, a restart, or the end of that app. Some of the tweaks that are part of jinsb do the same, the others still need it. A change here counts from the next time the tweaks are started.");
    if (s) return [T(@"Swiping jinsb away in the app switcher only removes its card: it goes on in the background. When it ends all the same, or after a respring, it comes back and starts the tweaks. That takes about half a minute, sometimes a few minutes. Every start can fail or restart the iPhone, as with Inject; after a crash right after one, or several starts without a quiet hour in between, jinsb waits for you. \"Respring\" in jinsb turns the tweaks off until the next Inject.\n\nThe tweaks of an app run until that app ends. An app that cannot be swiped away keeps them.")
        stringByAppendingString:keep_can_wake() ? @"" : [@"\n\n" stringByAppendingString:T(@"Background App Refresh is off for jinsb or for all apps: iOS does not start jinsb again after a respring. Turn it on in Settings > General > Background App Refresh.")]];
    return T(@"If SpringBoard crashes during an injection or within a minute after it, jinsb waits for you to tap Inject.\n\nThe Shortcuts app has the action \"Inject\": it starts the tweaks without opening jinsb."); }
- (UITableViewCell *)tableView:(UITableView *)tv cellForRowAtIndexPath:(NSIndexPath *)ip {
    UITableViewCell *cell = [[UITableViewCell alloc] initWithStyle:UITableViewCellStyleDefault reuseIdentifier:nil]; cell.textLabel.numberOfLines = 0;
    NSString *key = @[@[kInjectOnLaunch, kReturnHome], @[kKeepRunning, kKeepAfterRestart, kKeepApps], @[kResident]][ip.section][ip.row];
    cell.textLabel.text = @[@[T(@"Inject on launch"), T(@"Return to Home Screen")], @[T(@"Keep the tweaks running"), T(@"Also after a restart of the iPhone"), T(@"Apps with tweaks cannot be swiped away")], @[T(@"Stay without jinsb")]][ip.section][ip.row];
    NSArray *symbols = @[@[@"bolt.fill", @"house.fill"], @[@"infinity", @"arrow.clockwise", @"lock.fill"], @[@"moon.stars.fill"]];
    NSArray *colors = @[@[JTheme.orange, JTheme.cyan], @[JTheme.violet, JTheme.pink, [JTheme colorForName:@"apps"]], @[[JTheme colorForName:@"resident"]]];
    cell.imageView.image = [JTheme tileWithSymbol:symbols[ip.section][ip.row] color:colors[ip.section][ip.row] side:30]; cell.textLabel.font = [JTheme rounded:17 weight:UIFontWeightMedium style:UIFontTextStyleBody]; cell.textLabel.adjustsFontForContentSizeCategory = YES;
    cell.selectionStyle = UITableViewCellSelectionStyleNone; UISwitch *sw = [UISwitch new]; sw.on = ip.section == 2 ? rl_resident_wanted() : pref_on(key); sw.accessibilityLabel = cell.textLabel.text;
    [sw addAction:[UIAction actionWithHandler:^(UIAction *a) { BOOL on = ((UISwitch *)a.sender).on; if (ip.section != 1) { set_pref(key, on); return; }
        keep_set(key, on); if (!ip.row) [tv reloadRowsAtIndexPaths:@[[NSIndexPath indexPathForRow:1 inSection:1]] withRowAnimation:UITableViewRowAnimationNone]; }] forControlEvents:UIControlEventValueChanged]; cell.accessoryView = sw;
    if ([key isEqualToString:kKeepAfterRestart]) sw.enabled = keep_is_on(kKeepRunning);      // (it adds to the first one)
    return cell;
}
- (void)tableView:(UITableView *)tv willDisplayCell:(UITableViewCell *)cell forRowAtIndexPath:(NSIndexPath *)ip { [JTheme animateAppearanceOfCell:cell at:ip inTable:tv]; }
@end

// ---------------- look of the Log tab (presentation only) ----------------
static NSString *device_model(void) { char model[32] = {0}; size_t n = sizeof model - 1; sysctlbyname("hw.machine", model, &n, NULL, 0); return [NSString stringWithUTF8String:model] ?: @"iPhone"; }
static UIColor *log_rgb(uint32_t v) { return [UIColor colorWithRed:((v >> 16) & 0xff) / 255.0 green:((v >> 8) & 0xff) / 255.0 blue:(v & 0xff) / 255.0 alpha:1]; }
static UIColor *log_line_color(NSString *line) {        // nil: the plain colour
    static NSArray<NSArray *> *prefixes; static UIColor *bad, *good; static dispatch_once_t once;
    dispatch_once(&once, ^{ bad = log_rgb(0xFF6B81); good = log_rgb(0xB6FF3B);
        prefixes = @[@[@"[TIME]", log_rgb(0x6B7280)], @[@"[INJ]", log_rgb(0xC4B5FD)], @[@"[HOOK]", log_rgb(0x67E8F9)], @[@"[K]", log_rgb(0xFDBA74)], @[@"[JS", log_rgb(0xF9A8D4)],
                     @[@"[INFO]", log_rgb(0x93C5FD)], @[@"[SOURCES]", log_rgb(0x5EEAD4)], @[@"[CLEAN]", log_rgb(0x5EEAD4)], @[@"[WATCH]", log_rgb(0x9CA3AF)], @[@"[APP", log_rgb(0xFCD34D)]]; });
    if ([line hasPrefix:@"==="]) return good;
    if ([line rangeOfString:@"fail" options:NSCaseInsensitiveSearch].location != NSNotFound || [line rangeOfString:@"error" options:NSCaseInsensitiveSearch].location != NSNotFound
        || [line rangeOfString:@"crash" options:NSCaseInsensitiveSearch].location != NSNotFound || [line rangeOfString:@"exception" options:NSCaseInsensitiveSearch].location != NSNotFound) return bad;
    if ([line containsString:@"RESULT:"] || [line containsString:@"ready"]) return good;
    for (NSArray *p in prefixes) if ([line hasPrefix:p[0]]) return p[1];
    return nil;
}
static NSAttributedString *log_colored(NSString *text, NSUInteger *lines) {
    static UIFont *mono, *bold; static UIColor *plain; static dispatch_once_t once;
    dispatch_once(&once, ^{ mono = [UIFont monospacedSystemFontOfSize:10.5 weight:UIFontWeightRegular]; bold = [UIFont monospacedSystemFontOfSize:10.5 weight:UIFontWeightBold]; plain = log_rgb(0xE5E7EB); });
    NSMutableParagraphStyle *para = [NSMutableParagraphStyle new]; para.lineSpacing = 1.5; para.lineBreakMode = NSLineBreakByCharWrapping;
    NSMutableAttributedString *out = [[NSMutableAttributedString alloc] initWithString:text attributes:@{ NSFontAttributeName: mono, NSForegroundColorAttributeName: plain, NSParagraphStyleAttributeName: para }];
    __block NSUInteger count = 0;
    [text enumerateSubstringsInRange:NSMakeRange(0, text.length) options:NSStringEnumerationByLines usingBlock:^(NSString *line, NSRange r, NSRange enclosing, BOOL *stop) {
        count++; UIColor *c = log_line_color(line); if (c) [out addAttribute:NSForegroundColorAttributeName value:c range:r];
        if ([line hasPrefix:@"==="] || [line containsString:@"RESULT:"]) [out addAttribute:NSFontAttributeName value:bold range:r]; }];
    if (lines) *lines = count; return out;
}

@implementation MainViewController { UITextView *_tv; BOOL _busy; NSString *_crashed, *_crashCall; BOOL _ended; void (^_done)(void);
    // the look: header, status card, hero button, log card
    JGradientView *_ambient; CAGradientLayer *_fade; UIStackView *_top; UIView *_header, *_status, *_logCard, *_dot; JHeroButton *_hero; UIButton *_respringButton;
    UIImageView *_stateIcon; UILabel *_stateLabel, *_detailLabel, *_logCount; BOOL _renderPending, _wasReady; NSString *_shownState; }
+ (instancetype)shared { static MainViewController *c; static dispatch_once_t once; dispatch_once(&once, ^{ c = [self new]; }); return c; }
- (BOOL)busy { return _busy; }
- (void)injectThen:(void (^)(void))done { void (^before)(void) = _done; _done = ^{ if (before) before(); done(); }; [self inject]; }       // (with one already running: called when that one is through)
- (void)viewDidLoad {
    [super viewDidLoad]; self.title = @"jinsb"; [self buildInterface];
    _tv.editable = NO; _tv.delegate = self;
    // Inject and Respring are the two big buttons on the page (buildInterface); the rest stays in the bar
    self.navigationItem.leftBarButtonItem = [[UIBarButtonItem alloc] initWithImage:[UIImage systemImageNamed:@"gearshape.fill"] style:UIBarButtonItemStylePlain target:self action:@selector(openSettings)];
    self.navigationItem.leftBarButtonItem.accessibilityLabel = T(@"Settings");
    self.navigationItem.rightBarButtonItems = @[
        [[UIBarButtonItem alloc] initWithImage:[UIImage systemImageNamed:@"square.and.arrow.up"] style:UIBarButtonItemStylePlain target:self action:@selector(shareLog:)],
        [[UIBarButtonItem alloc] initWithImage:[UIImage systemImageNamed:@"trash"] style:UIBarButtonItemStylePlain target:self action:@selector(clean)] ];
    self.navigationItem.rightBarButtonItems[0].accessibilityLabel = T(@"Share the log"); self.navigationItem.rightBarButtonItems[1].accessibilityLabel = T(@"Clean up");
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(refresh) name:AppLogDidChange object:nil];
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(respring) name:@"jinsb.respring" object:nil];
    // A suspended app cannot answer hooks and SpringBoard's main thread would hang in the next hooked call: without a
    // keep-alive assertion the hooks leave when the app goes to the background and come back with it.
    [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationDidEnterBackgroundNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *n) {
        if (g_rl_ready && !g_rl_keepalive && !g_inj_local) { app_log("[HOOK] going to the background without keep-alive: hooks removed until the app is opened again"); rl_hooks_remove_all(); } }];
    [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationWillEnterForegroundNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *n) {
        if (g_rl_ready && !g_rl_keepalive && !g_inj_local) dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{ rl_hooks_install_pending(); }); }];
    NSArray *args = NSProcessInfo.processInfo.arguments;
    { extern const void *_dyld_get_shared_cache_range(size_t *length); size_t len = 0; const void *b = _dyld_get_shared_cache_range(&len);
      rl_log(@"[INJ] jinsb %@, this app's shared cache: 0x%llx (slide 0x%llx, %zu MB)", [NSBundle.mainBundle objectForInfoDictionaryKey:@"CFBundleShortVersionString"], (uint64_t)b, (uint64_t)b - 0x180000000ull, len >> 20); }
    log_device();
    { extern int g_local_handoff; g_local_handoff = [args containsObject:@"handoff"]; }
    { extern int g_pump_loop; g_pump_loop = [args containsObject:@"pumploop"]; }
    if ([args containsObject:@"local"]) dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{      // loopback: everything inside this app
        if (!inject_local() && !rl_start()) { rl_selftest(); app_log("=== ready ===");
            if ([args containsObject:@"cmd"]) { extern void rl_cmd_loop(void); rl_cmd_loop(); }       // the command channel against this app itself: new helpers run here before they run inside SpringBoard
        } else app_log("=== done ==="); });
    if ([args containsObject:@"inject"]) dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC), dispatch_get_main_queue(), ^{ [self inject]; });
    if ([args containsObject:@"ktest"]) dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{ kernel_selftest(); app_log("=== done ==="); });
    if ([args containsObject:@"respring"]) dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC), dispatch_get_main_queue(), ^{ [self respring]; });
    // Inject on launch: only when the user asked for it, the app was opened normally (not by a launch argument), and the
    // last run did not end during or right after an injection - otherwise a tweak that takes SpringBoard down would do it
    // again before the user can turn it off.
    NSString *who = nil, *what = nil;
    if (last_call_open([NSSearchPathForDirectoriesInDomains(NSLibraryDirectory, NSUserDomainMask, YES).firstObject stringByAppendingPathComponent:@"last_call"], &who, &what)) {
        rl_log(@"[JS %@] SpringBoard ended in the last run while this tweak was calling %@", who, what); _crashed = who; _crashCall = what; }
    last_call_stay_open([NSSearchPathForDirectoriesInDomains(NSLibraryDirectory, NSUserDomainMask, YES).firstObject stringByAppendingPathComponent:@"last_call_stay"]);
    if (!_crashed && last_call_stayed(&who, &what)) { rl_log(@"[JS %@] SpringBoard ended while this tweak was calling %@", who, what); _crashed = who; _crashCall = what; }
    // (when this app outlives SpringBoard: the next time it is opened)
    [NSNotificationCenter.defaultCenter addObserverForName:LastCallEnded object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *n) {
        self->_ended = YES; self->_crashed = n.userInfo[@"who"]; self->_crashCall = n.userInfo[@"what"]; [self showCrash]; }];
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(showCrash) name:UIApplicationDidBecomeActiveNotification object:nil];
    BOOL byArgs = [args containsObject:@"inject"] || [args containsObject:@"local"] || [args containsObject:@"ktest"] || [args containsObject:@"respring"];
    if (pref_on(kInjectOnLaunch) && !byArgs) {
        if (_crashed) app_log("[INJ] inject on launch skipped: SpringBoard ended during a call of a tweak");
        else if (pref_on(kUnsettled)) app_log("[INJ] inject on launch skipped: the last run ended during or just after an injection");
        else dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC), dispatch_get_main_queue(), ^{
            if (UIApplication.sharedApplication.applicationState != UIApplicationStateBackground) { [self inject]; return; }
            __block id seen = [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationDidBecomeActiveNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *n) {      // started in the background, where KeepRunning.m decides: once the user opens it
                [NSNotificationCenter.defaultCenter removeObserver:seen]; seen = nil; if (!g_rl_ready && !pref_on(kUnsettled)) [self inject]; }]; });
    }
}
- (void)viewDidAppear:(BOOL)animated { [super viewDidAppear:animated]; keep_still_here(); [self showCrash]; }
- (void)showCrash {         // once, when the user looks at this page
    NSString *who = nil, *what = nil; if (!_crashed && last_call_stayed(&who, &what)) { rl_log(@"[JS %@] SpringBoard ended while this tweak was calling %@", who, what); _crashed = who; _crashCall = what; }
    NSString *identifier = _crashed; if (!identifier || !self.view.window || self.presentedViewController || UIApplication.sharedApplication.applicationState != UIApplicationStateActive) return;
    _crashed = nil; if (_ended) { _ended = NO; last_call_clear(); }
    NSDictionary *p = sources_installed_package(identifier); NSString *name = [p[@"name"] isKindOfClass:NSString.class] ? p[@"name"] : identifier;
    [self alert:T(@"SpringBoard crashed") text:[NSString stringWithFormat:T(@"It happened while %@ was calling “%@”. That tweak may be the cause."), name, _crashCall]
         action:rl_tweak_on(identifier) ? [UIAlertAction actionWithTitle:T(@"Turn off this tweak") style:UIAlertActionStyleDefault handler:^(UIAlertAction *x) { rl_tweak_set(identifier, NO); }] : nil];
}
- (void)openSettings { [self.navigationController pushViewController:[JinsbSettingsViewController new] animated:YES]; }
- (void)scrollViewWillBeginDragging:(UIScrollView *)v { self.reading = YES; }
- (void)scrollViewDidScrollToTop:(UIScrollView *)v { self.reading = YES; }
- (void)scrollViewDidEndDragging:(UIScrollView *)v willDecelerate:(BOOL)more { if (!more) [self scrollViewDidEndDecelerating:v]; }
- (void)scrollViewDidEndDecelerating:(UIScrollView *)v {        // back at the end: new lines show again
    if (v.contentOffset.y + v.bounds.size.height - v.adjustedContentInset.bottom < v.contentSize.height - 30) return; self.reading = NO; [self refresh]; }
- (void)viewDidDisappear:(BOOL)animated { [super viewDidDisappear:animated]; self.reading = NO; [self refresh]; }
- (void)refresh {          // (lines come in bursts during an injection: the log is drawn at most about 8 times a second)
    [self updateStatus]; if (self.reading || _renderPending) return; _renderPending = YES;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.12 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ self->_renderPending = NO; [self render]; });
}
- (void)render {
    if (self.reading) return; NSString *t = app_log_text(); if (t.length > 60000) t = [t substringFromIndex:t.length - 60000];
    NSUInteger lines = 0; _tv.attributedText = log_colored(t, &lines); [_tv scrollRangeToVisible:NSMakeRange(_tv.text.length, 0)];
    _logCount.text = [NSString stringWithFormat:T(@"%lu lines"), (unsigned long)lines];
}

// ---------------- the look ----------------
- (void)buildInterface {
    UIView *v = self.view; v.backgroundColor = UIColor.systemGroupedBackgroundColor; UILayoutGuide *safe = v.safeAreaLayoutGuide;
    self.navigationItem.largeTitleDisplayMode = UINavigationItemLargeTitleDisplayModeNever; self.navigationItem.titleView = [UIView new];      // the wordmark on the page is the title
    // a soft glow of the palette behind the header
    _ambient = [JGradientView new]; _ambient.colors = @[[JTheme.violet colorWithAlphaComponent:0.34], [JTheme.pink colorWithAlphaComponent:0.24], [JTheme.cyan colorWithAlphaComponent:0.22]];
    _ambient.gradient.startPoint = CGPointMake(0, 0); _ambient.gradient.endPoint = CGPointMake(1, 1); _ambient.translatesAutoresizingMaskIntoConstraints = NO;
    _fade = [CAGradientLayer layer]; _fade.colors = @[(__bridge id)UIColor.blackColor.CGColor, (__bridge id)UIColor.clearColor.CGColor]; _fade.locations = @[@0.15, @1]; _ambient.layer.mask = _fade; [v addSubview:_ambient];
    // header: the gradient wordmark and the version
    JGradientLabel *word = [JGradientLabel new]; word.label.text = @"jinsb"; word.label.font = [JTheme roundedFixed:46 weight:UIFontWeightBlack]; word.colors = @[JTheme.violet, JTheme.pink, JTheme.orange, JTheme.cyan];
    UILabel *version = [UILabel new]; version.text = [NSString stringWithFormat:T(@"Version %@"), [NSBundle.mainBundle objectForInfoDictionaryKey:@"CFBundleShortVersionString"] ?: @"?"];
    version.font = [JTheme rounded:13 weight:UIFontWeightSemibold style:UIFontTextStyleFootnote]; version.textColor = UIColor.secondaryLabelColor; version.adjustsFontForContentSizeCategory = YES;
    UIStackView *header = [[UIStackView alloc] initWithArrangedSubviews:@[word, version]]; header.axis = UILayoutConstraintAxisVertical; header.alignment = UIStackViewAlignmentLeading; header.spacing = -2; _header = header;
    // status card in glass
    UIVisualEffectView *card = [JTheme glassCardWithCornerRadius:24]; _status = card;
    _stateIcon = [UIImageView new]; _stateIcon.contentMode = UIViewContentModeScaleAspectFit;
    _stateLabel = [UILabel new]; _stateLabel.font = [JTheme rounded:17 weight:UIFontWeightBold style:UIFontTextStyleHeadline]; _stateLabel.adjustsFontForContentSizeCategory = YES;
    _detailLabel = [UILabel new]; _detailLabel.font = [JTheme rounded:13 weight:UIFontWeightMedium style:UIFontTextStyleFootnote]; _detailLabel.textColor = UIColor.secondaryLabelColor; _detailLabel.adjustsFontForContentSizeCategory = YES; _detailLabel.numberOfLines = 2;
    char build[32] = {0}; size_t n = sizeof build - 1; sysctlbyname("kern.osversion", build, &n, NULL, 0);
    _detailLabel.text = [NSString stringWithFormat:@"%@ · iOS %@ (%s)", device_model(), UIDevice.currentDevice.systemVersion, build];
    _dot = [UIView new]; _dot.layer.cornerRadius = 5; _dot.translatesAutoresizingMaskIntoConstraints = NO;
    UIStackView *texts = [[UIStackView alloc] initWithArrangedSubviews:@[_stateLabel, _detailLabel]]; texts.axis = UILayoutConstraintAxisVertical; texts.spacing = 2;
    UIStackView *statusRow = [[UIStackView alloc] initWithArrangedSubviews:@[_stateIcon, texts, _dot]]; statusRow.spacing = 14; statusRow.alignment = UIStackViewAlignmentCenter; statusRow.translatesAutoresizingMaskIntoConstraints = NO;
    [card.contentView addSubview:statusRow]; card.isAccessibilityElement = YES;
    // the hero button and Respring
    _hero = [JHeroButton new]; [_hero addTarget:self action:@selector(inject) forControlEvents:UIControlEventTouchUpInside];
    UIButtonConfiguration *rc = [UIButtonConfiguration tintedButtonConfiguration]; rc.cornerStyle = UIButtonConfigurationCornerStyleCapsule; rc.buttonSize = UIButtonConfigurationSizeLarge;
    rc.title = T(@"Respring"); rc.image = [UIImage systemImageNamed:@"arrow.triangle.2.circlepath" withConfiguration:[UIImageSymbolConfiguration configurationWithPointSize:15 weight:UIImageSymbolWeightBold]]; rc.imagePadding = 8;
    rc.baseForegroundColor = JTheme.accent; rc.baseBackgroundColor = JTheme.accent;
    rc.titleTextAttributesTransformer = ^NSDictionary *(NSDictionary *incoming) { NSMutableDictionary *o = [incoming mutableCopy]; o[NSFontAttributeName] = [JTheme rounded:16 weight:UIFontWeightBold style:UIFontTextStyleCallout]; return o; };
    _respringButton = [UIButton buttonWithConfiguration:rc primaryAction:nil]; [_respringButton addTarget:self action:@selector(respring) forControlEvents:UIControlEventTouchUpInside];
    _top = [[UIStackView alloc] initWithArrangedSubviews:@[header, card, _hero, _respringButton]]; _top.axis = UILayoutConstraintAxisVertical; _top.spacing = 14; _top.translatesAutoresizingMaskIntoConstraints = NO;
    [_top setCustomSpacing:18 afterView:card]; [_top setCustomSpacing:10 afterView:_hero]; [v addSubview:_top];
    // the log in a dark card
    _logCard = [UIView new]; _logCard.backgroundColor = JTheme.logBackground; [JTheme roundContinuous:_logCard radius:24]; [JTheme softShadow:_logCard]; _logCard.translatesAutoresizingMaskIntoConstraints = NO;
    _logCard.overrideUserInterfaceStyle = UIUserInterfaceStyleDark; [v addSubview:_logCard];
    UIImageView *term = [[UIImageView alloc] initWithImage:[UIImage systemImageNamed:@"terminal.fill" withConfiguration:[UIImageSymbolConfiguration configurationWithPointSize:13 weight:UIImageSymbolWeightBold]]]; term.tintColor = JTheme.lime;
    UILabel *logTitle = [UILabel new]; logTitle.text = T(@"Log"); logTitle.font = [JTheme roundedFixed:15 weight:UIFontWeightBold]; logTitle.textColor = UIColor.whiteColor;
    _logCount = [UILabel new]; _logCount.font = [UIFont monospacedDigitSystemFontOfSize:11 weight:UIFontWeightMedium]; _logCount.textColor = [UIColor colorWithWhite:1 alpha:0.45];
    UIView *gap = [UIView new]; [gap setContentHuggingPriority:UILayoutPriorityDefaultLow - 1 forAxis:UILayoutConstraintAxisHorizontal];
    UIStackView *logHead = [[UIStackView alloc] initWithArrangedSubviews:@[term, logTitle, gap, _logCount]]; logHead.spacing = 8; logHead.alignment = UIStackViewAlignmentCenter; logHead.translatesAutoresizingMaskIntoConstraints = NO;
    [_logCard addSubview:logHead];
    _tv = [UITextView new]; _tv.translatesAutoresizingMaskIntoConstraints = NO; _tv.backgroundColor = UIColor.clearColor; _tv.textColor = [UIColor colorWithWhite:0.9 alpha:1];
    _tv.font = [UIFont monospacedSystemFontOfSize:10.5 weight:UIFontWeightRegular]; _tv.indicatorStyle = UIScrollViewIndicatorStyleWhite; _tv.textContainerInset = UIEdgeInsetsMake(2, 10, 12, 10); _tv.alwaysBounceVertical = YES;
    [_logCard addSubview:_tv];
    [NSLayoutConstraint activateConstraints:@[
        [_ambient.topAnchor constraintEqualToAnchor:v.topAnchor], [_ambient.leadingAnchor constraintEqualToAnchor:v.leadingAnchor], [_ambient.trailingAnchor constraintEqualToAnchor:v.trailingAnchor],
        [_ambient.heightAnchor constraintEqualToAnchor:v.heightAnchor multiplier:0.5],
        [_top.topAnchor constraintEqualToAnchor:safe.topAnchor constant:2], [_top.leadingAnchor constraintEqualToAnchor:safe.leadingAnchor constant:18], [_top.trailingAnchor constraintEqualToAnchor:safe.trailingAnchor constant:-18],
        [_stateIcon.widthAnchor constraintEqualToConstant:44], [_stateIcon.heightAnchor constraintEqualToConstant:44], [_dot.widthAnchor constraintEqualToConstant:10], [_dot.heightAnchor constraintEqualToConstant:10],
        [statusRow.topAnchor constraintEqualToAnchor:card.contentView.topAnchor constant:14], [statusRow.bottomAnchor constraintEqualToAnchor:card.contentView.bottomAnchor constant:-14],
        [statusRow.leadingAnchor constraintEqualToAnchor:card.contentView.leadingAnchor constant:16], [statusRow.trailingAnchor constraintEqualToAnchor:card.contentView.trailingAnchor constant:-18],
        [_hero.heightAnchor constraintEqualToConstant:68], [_respringButton.heightAnchor constraintGreaterThanOrEqualToConstant:48],
        [_logCard.topAnchor constraintEqualToAnchor:_top.bottomAnchor constant:18], [_logCard.leadingAnchor constraintEqualToAnchor:_top.leadingAnchor], [_logCard.trailingAnchor constraintEqualToAnchor:_top.trailingAnchor],
        [_logCard.bottomAnchor constraintEqualToAnchor:safe.bottomAnchor constant:-12],
        [logHead.topAnchor constraintEqualToAnchor:_logCard.topAnchor constant:14], [logHead.leadingAnchor constraintEqualToAnchor:_logCard.leadingAnchor constant:16], [logHead.trailingAnchor constraintEqualToAnchor:_logCard.trailingAnchor constant:-16],
        [_tv.topAnchor constraintEqualToAnchor:logHead.bottomAnchor constant:6], [_tv.leadingAnchor constraintEqualToAnchor:_logCard.leadingAnchor], [_tv.trailingAnchor constraintEqualToAnchor:_logCard.trailingAnchor],
        [_tv.bottomAnchor constraintEqualToAnchor:_logCard.bottomAnchor constant:-4] ]];
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(pulseDot) name:UIApplicationWillEnterForegroundNotification object:nil];
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(pulseDot) name:UIAccessibilityReduceMotionStatusDidChangeNotification object:nil];
    [self registerForTraitChanges:@[UITraitVerticalSizeClass.class] withAction:@selector(fitToHeight)];
    [self fitToHeight]; _wasReady = g_rl_ready; [self updateStatus];
}
- (void)viewDidLayoutSubviews { [super viewDidLayoutSubviews]; [CATransaction begin]; [CATransaction setDisableActions:YES]; _fade.frame = _ambient.bounds; [CATransaction commit]; }
- (void)fitToHeight {        // landscape on an iPhone: the log keeps its room, the header and the status card step aside
    BOOL low = self.traitCollection.verticalSizeClass == UIUserInterfaceSizeClassCompact; _header.hidden = low; _status.hidden = low;
}
- (void)pulseDot {
    [_dot.layer removeAnimationForKey:@"pulse"]; if (JTheme.reduceMotion) return;
    CABasicAnimation *a = [CABasicAnimation animationWithKeyPath:@"opacity"]; a.fromValue = @1; a.toValue = @0.25; a.duration = _busy ? 0.45 : 1.1; a.autoreverses = YES; a.repeatCount = HUGE_VALF; a.removedOnCompletion = NO;
    [_dot.layer addAnimation:a forKey:@"pulse"];
}
- (void)updateStatus {       // the status card and the hero button follow what the log tab already knows
    NSString *state, *symbol, *key; UIColor *color; BOOL ready = g_rl_ready && !_busy;
    if (_busy) { key = @"busy"; state = T(@"Injecting…"); symbol = @"bolt.fill"; color = JTheme.orange; }
    else if (g_rl_ready && !inj_target_alive()) { key = @"gone"; state = T(@"SpringBoard restarted"); symbol = @"exclamationmark.triangle.fill"; color = JTheme.pink; }
    else if (g_rl_ready) { key = @"ready"; state = T(@"Tweaks running"); symbol = @"checkmark.seal.fill"; color = JTheme.success; }
    else { key = @"idle"; state = T(@"Ready to inject"); symbol = @"sparkles"; color = JTheme.violet; }
    if (ready && !_wasReady && self.viewIfLoaded.window && UIApplication.sharedApplication.applicationState == UIApplicationStateActive) [JTheme showSuccessIn:self.viewIfLoaded];
    _wasReady = ready;
    if ([key isEqualToString:_shownState]) return; _shownState = key;
    _stateLabel.text = state; _stateIcon.image = [JTheme tileWithSymbol:symbol color:color side:44]; _dot.backgroundColor = color;
    _status.accessibilityLabel = [NSString stringWithFormat:@"%@, %@", state, _detailLabel.text];
    _hero.busy = _busy; _hero.calm = g_rl_ready && !_busy;
    if (_busy) { _hero.title = T(@"Injecting…"); _hero.subtitle = T(@"Keep jinsb open"); _hero.colors = JTheme.heroColors; }
    else if (g_rl_ready) { _hero.title = T(@"Injected"); _hero.subtitle = T(@"The tweaks are running"); _hero.symbol = @"checkmark.circle.fill"; _hero.colors = @[JTheme.success, JTheme.cyan, JTheme.violet]; }
    else { _hero.title = T(@"Inject"); _hero.subtitle = T(@"Start the tweaks"); _hero.symbol = @"bolt.fill"; _hero.colors = JTheme.heroColors; }
    [self pulseDot];
    if (!JTheme.reduceMotion && self.viewIfLoaded.window) { [UIView transitionWithView:_status duration:0.3 options:UIViewAnimationOptionTransitionCrossDissolve | UIViewAnimationOptionAllowUserInteraction animations:nil completion:nil]; }
}
// (the respring can take the app down before the system has written a setting changed a moment ago)
// Once tweaks run, SpringBoard is asked to end itself: the page in Respring.m does not get an iPad Pro with M1 to restart (#134).
// It is still the way before an injection, and when SpringBoard has not ended within 5 s.
- (void)respring {
    settled(); keep_stopping(); last_call_stop((int)g_inj_sbpid); pid_t was = (pid_t)g_inj_sbpid;
    if (!g_rl_ready || was <= 0) { respring_present(self); return; }
    app_log("[INJ] respring: SpringBoard is asked to end");
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{ rl_m(rl_m(rl_class("UIApplication"), "sharedApplication", 0), "terminateWithSuccess", 0); });
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 5 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{ if (kill(was, 0) && errno == ESRCH) return; app_log("[INJ] respring: SpringBoard is still there, trying the other way"); respring_present(self); });
}
- (void)alert:(NSString *)title text:(NSString *)text action:(UIAlertAction *)action {
    UIAlertController *a = [UIAlertController alertControllerWithTitle:title message:text preferredStyle:UIAlertControllerStyleAlert];
    if (action) [a addAction:action]; [a addAction:[UIAlertAction actionWithTitle:action ? T(@"Cancel") : T(@"OK") style:UIAlertActionStyleCancel handler:nil]]; [self presentViewController:a animated:YES completion:nil];
}
- (void)clean {
    if (!g_rl_ready) { [self alert:T(@"Clean up") text:T(@"Tap Inject first: SpringBoard starts the cleanup.") action:nil]; return; }
    [self alert:T(@"Clean up") text:T(@"iOS deletes the files that earlier injections left in System Data. This can take several minutes.") action:[UIAlertAction actionWithTitle:T(@"Clean up") style:UIAlertActionStyleDestructive handler:^(UIAlertAction *x) {
        dispatch_async(rl_tweak_queue(), ^{ NSString *why = clean_old_models(); if (why) dispatch_async(dispatch_get_main_queue(), ^{ [self alert:T(@"Clean up") text:why action:nil]; }); }); }]];
}
// The log file holds the earlier runs too: after a freeze or a restart it is the only record of the run that failed.
- (void)shareLog:(UIBarButtonItem *)item {
    NSURL *file = [NSURL fileURLWithPath:[Docs() stringByAppendingPathComponent:@"jinsb_log.txt"]];
    UIActivityViewController *share = [[UIActivityViewController alloc] initWithActivityItems:@[file] applicationActivities:nil];
    share.popoverPresentationController.barButtonItem = item; [self presentViewController:share animated:YES completion:nil];
}
- (void)inject {
    // A second injection into a SpringBoard whose main thread already waits on this app's hooks borrows that very
    // thread again and stops it for good: the phone freezes. Once per run of the app is all it takes.
    if (g_rl_ready && !inj_target_alive()) { [self alert:T(@"Inject") text:T(@"SpringBoard has restarted, so the tweaks have stopped. Close this app, open it again and tap Inject.") action:nil]; return; }
    if (g_rl_ready) {
        UIAlertController *a = [UIAlertController alertControllerWithTitle:T(@"Already injected") message:T(@"The tweaks are running. To start other tweaks, close this app, open it again and tap Inject.") preferredStyle:UIAlertControllerStyleAlert];
        if (keep_is_on(kKeepRunning) && !g_inj_local) {       // jinsb's card cannot be swiped away then: it ends and comes back by itself
            a.message = T(@"The tweaks are running. To start other tweaks, jinsb has to start again: it closes, and the tweaks are back after about half a minute.");
            [a addAction:[UIAlertAction actionWithTitle:T(@"Start again") style:UIAlertActionStyleDefault handler:^(UIAlertAction *x) { NSString *wait = keep_restart(); if (wait) [self alert:T(@"Start again") text:wait action:nil]; }]]; }
        [a addAction:[UIAlertAction actionWithTitle:keep_is_on(kKeepRunning) ? T(@"Cancel") : T(@"OK") style:UIAlertActionStyleCancel handler:nil]]; [self presentViewController:a animated:YES completion:nil]; return;
    }
    if (_busy) return; _busy = YES; [self updateStatus]; set_pref(kUnsettled, YES); keep_injecting(!g_unasked); g_unasked = NO; UIApplication.sharedApplication.idleTimerDisabled = YES;      // (the display stays on while it injects)
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        kernel_run(inject_hook);
        { extern int g_inj_armed, inject_target_phase2(void); if (g_inj_armed) inject_target_phase2(); }       // target mode (an ordinary app), see Inject.m
        // hooks go in only after the kernel session has been closed
        NSArray *args = NSProcessInfo.processInfo.arguments;
        if (g_inj_ready && !rl_start()) {
            rl_keepalive(); keep_injected(); if ([args containsObject:@"selftest"]) rl_selftest(); app_log("=== ready ===");
            rl_log(@"%@", keep_is_on(kKeepRunning) ? T(@"jinsb keeps the tweaks running, see Settings.") : rl_resident_wanted() ? T(@"Keep this app open in the background: closing it removes the tweaks that run in jinsb, and a respring removes all of them.") : T(@"Keep this app open in the background: closing it or a respring removes the tweaks."));
            if ([args containsObject:@"home"]) dispatch_async(dispatch_get_main_queue(), ^{ [UIApplication.sharedApplication performSelector:NSSelectorFromString(@"suspend")]; });
            if ([args containsObject:@"cmd"]) { extern void rl_cmd_loop(void); static dispatch_once_t once; dispatch_once(&once, ^{ dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{ rl_cmd_loop(); }); }); }      // development: commands from the Mac (Cmd.m)
            if ([args containsObject:@"mwpress"]) @autoreleasepool { @try {        // test aid: the long-press action MilkyWay attaches to the app switcher's cards, sent to every card as the gesture would send it
                sleep(6);
                // the action only looks at [gesture state]: any object whose -state is 1 (UIGestureRecognizerStateBegan) will do - a paused property animator is "active" = 1
                id fake = [[(id)rl_getClass("UIViewPropertyAnimator") alloc] initWithDuration:600 curve:0 animations:nil]; [fake pauseAnimation];
                for (NSString *cn in @[@"SBAppSwitcherPageView", @"SBFluidSwitcherItemContainer"]) { NSArray *cards = rl_find_views(cn.UTF8String);
                    rl_log(@"[WATCH] %lu %@ in SpringBoard's windows; stand-in gesture state %ld", (unsigned long)cards.count, cn, (long)[(UIGestureRecognizer *)fake state]);
                    for (id card in cards) { if (rl_find_views("MWWindowView").count >= 2) break; ((void (*)(id, SEL, id))objc_msgSend)(card, NSSelectorFromString(@"mw_longPressAction:"), fake); sleep(1); }
                    if (cards.count) break; }
                sleep(6); rl_dump_views("MWWindowView"); rl_screenshot([Docs() stringByAppendingPathComponent:@"mwp.png"]);
            } @catch (id e) { rl_log(@"[WATCH] exception: %@", e); } }
            for (NSString *a in args) if ([a hasPrefix:@"mwtest="]) {       // test aid: MilkyWay's own window function for that app (which must be running), as the long-press in the app switcher would call it
                extern void mw_createWindowForApp(NSString *bundleID, NSString *sceneID) __attribute__((weak_import)); NSString *bid = [a substringFromIndex:7];
                sleep(25); rl_log(@"[WATCH] MilkyWay: window for %@", bid);
                if (&mw_createWindowForApp) dispatch_async(rl_tweak_queue(), ^{ @try { mw_createWindowForApp(bid, nil); } @catch (id e) { rl_log(@"[WATCH] exception: %@", e); } });
                sleep(10); rl_log(@"[WATCH] hook calls %@", rl_hook_stats()); rl_dump_views("MWWindowView"); rl_screenshot([Docs() stringByAppendingPathComponent:@"mw1.png"]);
                @try { id app = [(id)rl_getClass("UIApplication") sharedApplication]; SEL home = NSSelectorFromString(@"_simulateHomeButtonPress");          // to the home screen: the window must stay, with the app live in it
                    if ([app respondsToSelector:home]) { ((void (*)(id, SEL))objc_msgSend)(app, home); sleep(4); rl_screenshot([Docs() stringByAppendingPathComponent:@"mw2.png"]); } else rl_log(@"[WATCH] no _simulateHomeButtonPress here");
                } @catch (id e) { rl_log(@"[WATCH] exception: %@", e); }
            }
            if ([args containsObject:@"mwbuttons"] || [args containsObject:@"mwclose"]) @autoreleasepool { @try {      // test aid: the buttons of MilkyWay's window, pressed the way UIKit does it (SpringBoard sends the action)
                uint64_t v = rl_find_view("MWWindowView"); id wv = v ? rl_import(v, 1, 0) : nil; if (!wv) rl_log(@"[WATCH] no MWWindowView on screen");
                int k = 0; for (NSString *name in !wv ? @[] : [args containsObject:@"mwclose"] ? @[@"closeButton"] : @[@"maxButton", @"minButton", @"minButton", @"closeButton"]) {
                    UIControl *btn = ((id (*)(id, SEL))objc_msgSend)(wv, NSSelectorFromString(name)); [btn sendActionsForControlEvents:UIControlEventTouchUpInside]; sleep(2);
                    CGRect fr = [(UIView *)wv frame]; rl_log(@"[WATCH] %@ pressed: window frame {%.0f,%.0f,%.0f,%.0f} in a window: %d", name, fr.origin.x, fr.origin.y, fr.size.width, fr.size.height, [(UIView *)wv window] != nil);
                    rl_screenshot([Docs() stringByAppendingPathComponent:[NSString stringWithFormat:@"mwb%d.png", ++k]]); }
            } @catch (id e) { rl_log(@"[WATCH] exception: %@", e); } }
            if ([args containsObject:@"watch"]) for (int i = 1; i <= 9; i++) {         // test aid: progress while the app sits in the background
                sleep(10); rl_log(@"[WATCH] %d s after ready: hook calls %@", i * 10, rl_hook_stats());
                if (i == 1) rl_poke_views("STUIStatusBarStringView");
                if (i == 2 || i == 8) { rl_dump_views("STUIStatusBarStringView"); rl_screenshot([Docs() stringByAppendingPathComponent:[NSString stringWithFormat:@"shot%d.png", i]]); }
            }
        } else app_log("=== done ===");
        dispatch_async(dispatch_get_main_queue(), ^{ self->_busy = NO; [self updateStatus]; UIApplication.sharedApplication.idleTimerDisabled = g_rl_ready && !g_rl_keepalive;
            void (^done)(void) = self->_done; self->_done = nil; if (done) done();
            if (!g_rl_ready) { settled(); return; }       // nothing is holding SpringBoard, so there is nothing to walk back into
            dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 60 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{ if (inj_target_alive()) settled(); });       // past this, a relaunch is an ordinary one - unless SpringBoard did not live to see it
            if (g_rl_keepalive && pref_on(kReturnHome) && UIApplication.sharedApplication.applicationState == UIApplicationStateActive)
                dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.6 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ [UIApplication.sharedApplication performSelector:NSSelectorFromString(@"suspend")]; });
        });
    });
}
@end

extern double g_inj_latest;       // Inject.m
// The action of the Shortcuts app (Shortcuts.swift): iOS has started the app in the background, without a window.
void inject_in_background_until(double latest, void (^done)(NSString *why));
void inject_in_background(void (^done)(NSString *why)) { inject_in_background_until(0, done); }
BOOL inject_is_busy(void) { return MainViewController.shared.busy; }
void inject_in_background_until(double latest, void (^done)(NSString *why)) {      // latest: see g_inj_latest; 0 = a shortcut, 16 s from now
    dispatch_async(dispatch_get_main_queue(), ^{
        prefs_keep_copy(); MainViewController *c = MainViewController.shared; BOOL unsettled = pref_on(kUnsettled);
        if (g_rl_ready) { done(nil); return; }
        if (unsettled && !c.busy) { app_log("[INJ] shortcut: skipped, the last run ended during or just after an injection"); done(T(@"jinsb was closed during an injection or right after it. Open jinsb and tap Inject.")); return; }
        app_log("[INJ] shortcut: injecting in the background");
        UIApplication *app = UIApplication.sharedApplication; __block UIBackgroundTaskIdentifier task = [app beginBackgroundTaskWithName:@"inject" expirationHandler:^{ app_log("[INJ] shortcut: iOS ends the background time"); [app endBackgroundTask:task]; task = UIBackgroundTaskInvalid; }];
        [c loadViewIfNeeded]; g_inj_latest = latest ?: CFAbsoluteTimeGetCurrent() + ([NSProcessInfo.processInfo.arguments containsObject:@"late"] ? 1 : 16);
        g_unasked = latest != 0 && !c.busy; [c injectThen:^{
            g_inj_latest = 0;
            NSString *why = nil;
            if (!g_rl_ready) why = T(@"The injection failed. Open jinsb to see the log.");
            else if (!g_rl_keepalive && app.applicationState == UIApplicationStateBackground) { rl_hooks_remove_all(); why = T(@"iOS does not let jinsb run in the background. Open jinsb instead."); }
            done(why); if (task != UIBackgroundTaskInvalid) { [app endBackgroundTask:task]; task = UIBackgroundTaskInvalid; }
        }];
    });
}
