// ArcDock - more than four apps in the dock: up to ten icons; the ones that don't fit are reached by
// swiping the dock sideways, and the nearest spot is snapped to with a short ease.  The icons are the
// dock's own; nothing is hooked, SpringBoard lays the dock out itself after the list's numbers are
// changed (the same two places Dock5 changes on the floating dock, plus setGridSize: where the list's
// model has it).
#import <UIKit/UIKit.h>
#import <dispatch/dispatch.h>

#define AD "ArcDock"

struct SBHIconGridSize { uint16_t width; uint16_t height; };

// The dock list's own methods (SBDockIconListView) and its layout objects; declared so the
// compiler lets us send them without knowing SpringBoard's headers.
@interface UIView (ArcDockDockList)
- (id)layout;
- (id)model;
- (void)setIconsNeedLayout;
- (void)layoutIconsNow;
@end

@interface NSObject (ArcDockDockLayout)
- (id)layoutConfiguration;
@end

@interface NSObject (ArcDockDockLayoutConfig)
- (NSInteger)numberOfPortraitRows;
- (NSInteger)numberOfPortraitColumns;
- (void)setNumberOfPortraitColumns:(NSInteger)columns;
- (NSInteger)numberOfLandscapeRows;
- (NSInteger)numberOfLandscapeColumns;
- (void)setNumberOfLandscapeRows:(NSInteger)rows;
@end

@interface NSObject (ArcDockModel)
- (NSUInteger)maxNumberOfIcons;
- (struct SBHIconGridSize)gridSize;
- (void)setGridSize:(struct SBHIconGridSize)size;
@end

static UIView *adFindDock(void) {
    NSArray *v = rl_find_views("SBDockView");
    if (v.count) return v.firstObject;
    NSArray *f = rl_find_views("SBFloatingDockView");
    return f.firstObject;
}

// The icon list inside the dock: SBDockIconListView (bar) / SBFloatingDockIconListView.
static UIView *adFindList(UIView *dock) {
    if (!dock) return nil;
    NSMutableArray *q = [NSMutableArray arrayWithObject:dock];
    while (q.count) {
        UIView *x = q.firstObject; [q removeObjectAtIndex:0];
        for (UIView *c in x.subviews) {
            NSString *n = NSStringFromClass(c.class);
            if ([n hasSuffix:@"DockIconListView"]) return c;
            if (q.count < 200) [q addObject:c];
        }
    }
    return nil;
}

static NSInteger adWantIcons(void) { double v = rl_pref_double(AD, "icons"); if (v < 4 || v > 10) v = 10; return (NSInteger)v; }

// Change the dock's own numbers: the list layout's columns/rows and the model's grid size.
static BOOL adSetCount(UIView *list, NSInteger want) {
    BOOL changed = NO;
    @try {
        id layout = [(id)list layout];
        id config = [layout respondsToSelector:@selector(layoutConfiguration)] ? [layout layoutConfiguration] : nil;
        if (config) {
            NSInteger rows = [config respondsToSelector:@selector(numberOfPortraitRows)] ? [config numberOfPortraitRows] : 0;
            NSInteger cols = [config respondsToSelector:@selector(numberOfPortraitColumns)] ? [config numberOfPortraitColumns] : 0;
            rl_log(@"[ArcDock] layout %@ config rows=%ld cols=%ld (want %ld)",
                   NSStringFromClass([layout class]), (long)rows, (long)cols, (long)want);
            if (rows == 1 && cols >= 4 && cols != want && [config respondsToSelector:@selector(setNumberOfPortraitColumns:)]) {
                [config setNumberOfPortraitColumns:want]; changed = YES;
            }
            // a dock that also carries landscape numbers (4 x 1 in landscape)
            if ([config respondsToSelector:@selector(numberOfLandscapeColumns)] &&
                [config respondsToSelector:@selector(numberOfLandscapeRows)]) {
                NSInteger lc = [config numberOfLandscapeColumns], lr = [config numberOfLandscapeRows];
                if (lc == 1 && lr >= 4 && lr != want &&
                    [config respondsToSelector:@selector(setNumberOfLandscapeRows:)]) {
                    [config setNumberOfLandscapeRows:want]; changed = YES;
                }
            }
        } else {
            rl_log(@"[ArcDock] no layoutConfiguration on %@", NSStringFromClass([layout class]));
        }
    } @catch (NSException *e) { rl_log(@"[ArcDock] config: %@", e); }
    @try {
        id model = [(id)list model];
        if (model) {
            rl_log(@"[ArcDock] model %@ maxNumberOfIcons=%lu", NSStringFromClass([model class]),
                   (unsigned long)([model respondsToSelector:@selector(maxNumberOfIcons)] ? [model maxNumberOfIcons] : 0));
            struct SBHIconGridSize g = {0, 0};
            if (rl_ivar_bytes(model, "_gridSize", &g, sizeof g, 0) == 0) {
                rl_log(@"[ArcDock] model grid now %u x %u", g.width, g.height);
                if (g.width >= 4 && g.height == 1 && g.width != want) { g.width = (uint16_t)want; changed |= rl_ivar_bytes(model, "_gridSize", &g, sizeof g, 1) == 0; }
                else if (g.height >= 4 && g.width == 1 && g.height != want) { g.height = (uint16_t)want; changed |= rl_ivar_bytes(model, "_gridSize", &g, sizeof g, 1) == 0; }
            } else {
                rl_log(@"[ArcDock] _gridSize not readable on model");
            }
        } else {
            rl_log(@"[ArcDock] list has no model");
        }
    } @catch (NSException *e) { rl_log(@"[ArcDock] model: %@", e); }
    if (changed) {
        @try { [(id)list setIconsNeedLayout]; [(id)list layoutIconsNow]; } @catch (NSException *e) { rl_log(@"[ArcDock] layout: %@", e); }
        @try { [list setNeedsLayout]; } @catch (NSException *e) {}
        rl_log(@"[ArcDock] dock list set to %ld icons", (long)want);
    }
    return changed;
}

#pragma mark - swipe

@interface ArcDockPan : NSObject <UIGestureRecognizerDelegate>
@property (nonatomic, strong) UIPanGestureRecognizer *pan;
@property (nonatomic, weak) UIView *dock;
@property (nonatomic, weak) UIView *list;
@property (nonatomic, assign) CGFloat start;
@property (nonatomic, assign) CGFloat offset;
@end

@implementation ArcDockPan

static void adSetOffset(UIView *list, CGFloat off) {
    if (!list) return;
    CATransform3D t = CATransform3DIdentity;
    t.m41 = off;
    list.layer.transform = t;
}

- (CGFloat)maxShift {
    UIView *dock = self.dock, *list = self.list;
    if (!dock || !list) return 0;
    CGFloat room = list.bounds.size.width - dock.bounds.size.width;
    return room > 4 ? room : 0;
}

// The spots the icons snap to: one dock width apart.
- (CGFloat)snap:(CGFloat)off {
    CGFloat max = [self maxShift];
    if (max <= 0) return 0;
    CGFloat step = self.dock.bounds.size.width * 0.8;
    if (step < 40) step = 40;
    CGFloat k = round(off / step);
    CGFloat v = k * step;
    if (v > 0) v = 0;
    if (v < -max) v = -max;
    return v;
}

- (void)handle:(UIPanGestureRecognizer *)g {
    UIView *list = self.list, *dock = self.dock;
    if (!list || !dock) return;
    if (g.state == UIGestureRecognizerStateBegan) {
        self.start = self.offset;
        [list.layer removeAllAnimations];
    } else if (g.state == UIGestureRecognizerStateChanged) {
        CGFloat dx = [g translationInView:dock].x;
        CGFloat off = self.start + dx;
        CGFloat max = [self maxShift];
        if (off > 10) off = 10;                    // rubber band on the left
        else if (off < -(max + 10)) off = -(max + 10);
        self.offset = off;
        adSetOffset(list, off);
    } else if (g.state == UIGestureRecognizerStateEnded || g.state == UIGestureRecognizerStateCancelled) {
        CGFloat want = [self snap:self.offset];
        self.offset = want;
        [UIView animateWithDuration:0.25 delay:0 options:UIViewAnimationOptionCurveEaseOut | UIViewAnimationOptionAllowUserInteraction
                         animations:^{ adSetOffset(list, want); } completion:nil];
        rl_log(@"[ArcDock] snap %.0f -> %.0f (max %.0f)", (double)self.offset, (double)want, (double)[self maxShift]);
    }
}
@end

#pragma mark - controller

static ArcDockPan *gPan;
static dispatch_source_t adTimer;

static void adApply(void) {
    if (!rl_pref_bool(AD, "enabled")) { if (gPan.list) adSetOffset(gPan.list, gPan.offset); return; }
    UIView *dock = adFindDock(), *list = adFindList(dock);
    if (!dock || !list) { rl_log(@"[ArcDock] no dock/list found (dock=%@)", dock ? NSStringFromClass(dock.class) : @"nil"); return; }
    // icon capacity is done in tweak.js (DockPlus method: layout numbers, grid size, visible ranges)
    if (gPan.dock != dock || gPan.list != list) {
        if (gPan.pan) { @try { [gPan.pan.view removeGestureRecognizer:gPan.pan]; } @catch (NSException *e) {} }
        gPan = [ArcDockPan new];
        gPan.dock = dock; gPan.list = list; gPan.offset = 0;
        gPan.pan = [[UIPanGestureRecognizer alloc] initWithTarget:gPan action:@selector(handle:)];
        gPan.pan.delegate = gPan;
        gPan.pan.maximumNumberOfTouches = 1;
        [dock addGestureRecognizer:gPan.pan];
        rl_log(@"[ArcDock] dock found: %@, list %@", NSStringFromClass(dock.class), NSStringFromClass(list.class));
    }
}

__attribute__((constructor)) static void ArcDockInit(void) {
    dispatch_async(dispatch_get_main_queue(), ^{
        adApply();
        if (adTimer) return;
        adTimer = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, dispatch_get_main_queue());
        dispatch_source_set_timer(adTimer, dispatch_time(DISPATCH_TIME_NOW, 2 * NSEC_PER_SEC), 3 * NSEC_PER_SEC, NSEC_PER_SEC);
        dispatch_source_set_event_handler(adTimer, ^{ @try { adApply(); } @catch (id e) {} });
        dispatch_resume(adTimer);
    });
}
