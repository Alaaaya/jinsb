//  Theme.m - see Theme.h. Presentation only.
#import "Theme.h"
#import <QuartzCore/QuartzCore.h>
#import <objc/runtime.h>
#import <objc/message.h>

static UIColor *hex(uint32_t rgb) { return [UIColor colorWithRed:((rgb >> 16) & 0xff) / 255.0 green:((rgb >> 8) & 0xff) / 255.0 blue:(rgb & 0xff) / 255.0 alpha:1]; }
static UIColor *dynamic(uint32_t light, uint32_t dark) {
    UIColor *l = hex(light), *d = hex(dark);
    return [UIColor colorWithDynamicProvider:^UIColor *(UITraitCollection *t) { return t.userInterfaceStyle == UIUserInterfaceStyleDark ? d : l; }];
}
static UIColor *shade(UIColor *c, CGFloat by) {       // by > 0: lighter, < 0: darker
    CGFloat h, s, b, a; if (![c getHue:&h saturation:&s brightness:&b alpha:&a]) return c;
    return by > 0 ? [UIColor colorWithHue:h saturation:MAX(0, s - by * 0.6) brightness:MIN(1, b + by) alpha:a] : [UIColor colorWithHue:h saturation:MIN(1, s - by * 0.2) brightness:MAX(0, b + by) alpha:a];
}
static CGFloat luminance(UIColor *c) { CGFloat r = 0, g = 0, b = 0, a = 0; [c getRed:&r green:&g blue:&b alpha:&a]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
static NSArray *cg(NSArray<UIColor *> *colors, UITraitCollection *t) {
    NSMutableArray *a = [NSMutableArray array]; for (UIColor *c in colors) [a addObject:(__bridge id)[c resolvedColorWithTraitCollection:t].CGColor]; return a;
}
static const void *kSeenRows = &kSeenRows;

@implementation JTheme
+ (UIColor *)violet { return hex(0x7C3AED); }
+ (UIColor *)pink { return hex(0xFF2D87); }
+ (UIColor *)cyan { return hex(0x00D4FF); }
+ (UIColor *)lime { return hex(0xB6FF3B); }
+ (UIColor *)orange { return hex(0xFF7A00); }
+ (UIColor *)accent { static UIColor *c; static dispatch_once_t once; dispatch_once(&once, ^{ c = dynamic(0x7C3AED, 0xA78BFA); }); return c; }
+ (UIColor *)success { static UIColor *c; static dispatch_once_t once; dispatch_once(&once, ^{ c = dynamic(0x22C55E, 0x4ADE80); }); return c; }
+ (UIColor *)logBackground { static UIColor *c; static dispatch_once_t once; dispatch_once(&once, ^{ c = dynamic(0x14121F, 0x0B0A12); }); return c; }
+ (NSArray<UIColor *> *)heroColors { return @[hex(0x7C3AED), hex(0xFF2D87), hex(0xFF7A00)]; }
+ (NSArray<UIColor *> *)bannerColors { return @[hex(0x00D4FF), hex(0x7C3AED), hex(0xFF2D87)]; }
+ (BOOL)reduceMotion { return UIAccessibilityIsReduceMotionEnabled(); }

+ (UIFont *)rounded:(CGFloat)size weight:(UIFontWeight)weight style:(UIFontTextStyle)style {
    UIFont *base = [UIFont systemFontOfSize:size weight:weight];
    UIFontDescriptor *d = [base.fontDescriptor fontDescriptorWithDesign:UIFontDescriptorSystemDesignRounded];
    UIFont *f = d ? [UIFont fontWithDescriptor:d size:size] : base;
    return [[UIFontMetrics metricsForTextStyle:style] scaledFontForFont:f];
}
+ (UIFont *)roundedFixed:(CGFloat)size weight:(UIFontWeight)weight {
    UIFont *base = [UIFont systemFontOfSize:size weight:weight];
    UIFontDescriptor *d = [base.fontDescriptor fontDescriptorWithDesign:UIFontDescriptorSystemDesignRounded];
    return d ? [UIFont fontWithDescriptor:d size:size] : base;
}
+ (UIColor *)colorForName:(NSString *)name {
    static NSArray<UIColor *> *palette; static dispatch_once_t once;
    dispatch_once(&once, ^{ palette = @[hex(0x7C3AED), hex(0xFF2D87), hex(0x00B8E6), hex(0xFF7A00), hex(0x5856D6), hex(0x10B981), hex(0xFF3B5C), hex(0x0A84FF), hex(0xF5A300), hex(0xC026D3)]; });
    uint32_t h = 5381; NSString *s = name.lowercaseString ?: @""; for (NSUInteger i = 0; i < s.length; i++) h = ((h << 5) + h) + [s characterAtIndex:i];
    return palette[h % palette.count];
}
+ (NSString *)symbolForTweak:(NSString *)name {
    NSString *n = name.lowercaseString ?: @"";
    NSArray<NSArray<NSString *> *> *map = @[
        @[@"nethud", @"speedometer"], @[@"2nd", @"calendar"], @[@"milkyway", @"macwindow.on.rectangle"], @[@"atria", @"square.grid.3x3.fill"],
        @[@"dock", @"dock.rectangle"], @[@"mirror", @"rectangle.lefthalf.inset.filled"], @[@"cylinder", @"cube.transparent.fill"], @[@"font", @"textformat"],
        @[@"clip", @"doc.on.clipboard.fill"], @[@"theme", @"paintpalette.fill"], @[@"action", @"button.programmable"], @[@"keyboard", @"keyboard.fill"],
        @[@"label", @"textformat.size"], @[@"dots", @"circle.grid.2x1.fill"], @[@"snap", @"camera.viewfinder"], @[@"charge", @"bolt.batteryblock.fill"],
        @[@"switcher", @"rectangle.stack.fill"], @[@"arab", @"character.bubble.fill"], @[@"clear", @"sparkles"], @[@"status", @"chart.bar.fill"],
        @[@"selftest", @"checkmark.seal.fill"] ];
    for (NSArray *m in map) if ([n containsString:m[0]]) return m[1];
    return @"puzzlepiece.extension.fill";
}
+ (UIImage *)tileWithSymbol:(NSString *)symbol color:(UIColor *)color side:(CGFloat)side {
    static NSCache *cache; static dispatch_once_t once; dispatch_once(&once, ^{ cache = [NSCache new]; });
    UIColor *c = [color resolvedColorWithTraitCollection:UITraitCollection.currentTraitCollection];
    CGFloat r = 0, g = 0, b = 0, a = 0; [c getRed:&r green:&g blue:&b alpha:&a];
    NSString *key = [NSString stringWithFormat:@"%@|%.3f,%.3f,%.3f|%.0f", symbol, r, g, b, side]; UIImage *known = [cache objectForKey:key]; if (known) return known;
    UIColor *top = shade(c, 0.12), *bottom = shade(c, -0.10); BOOL light = luminance(c) > 0.62;
    UIImageSymbolConfiguration *conf = [UIImageSymbolConfiguration configurationWithPointSize:side * 0.46 weight:UIImageSymbolWeightSemibold];
    UIImage *glyph = [UIImage systemImageNamed:symbol withConfiguration:conf] ?: [UIImage systemImageNamed:@"puzzlepiece.extension.fill" withConfiguration:conf];
    glyph = [glyph imageWithTintColor:light ? [UIColor colorWithWhite:0 alpha:0.78] : UIColor.whiteColor renderingMode:UIImageRenderingModeAlwaysOriginal];
    UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat preferredFormat]; format.opaque = NO;
    UIImage *tile = [[[UIGraphicsImageRenderer alloc] initWithSize:CGSizeMake(side, side) format:format] imageWithActions:^(UIGraphicsImageRendererContext *x) {
        CGRect box = CGRectMake(0, 0, side, side); UIBezierPath *shape = [UIBezierPath bezierPathWithRoundedRect:box cornerRadius:side * 0.27]; [shape addClip];
        CGColorSpaceRef space = CGColorSpaceCreateDeviceRGB(); CGFloat locations[] = {0, 1};
        CGGradientRef grad = CGGradientCreateWithColors(space, (__bridge CFArrayRef)@[(__bridge id)top.CGColor, (__bridge id)bottom.CGColor], locations);
        CGContextDrawLinearGradient(x.CGContext, grad, CGPointMake(0, 0), CGPointMake(side, side), 0); CGGradientRelease(grad); CGColorSpaceRelease(space);
        [[UIColor colorWithWhite:1 alpha:0.18] setFill]; [[UIBezierPath bezierPathWithOvalInRect:CGRectMake(-side * 0.3, -side * 0.75, side * 1.6, side * 1.15)] fill];     // a soft gloss at the top
        if (glyph) { CGSize s = glyph.size; CGFloat k = MIN(1, MIN(side * 0.62 / MAX(s.width, 1), side * 0.62 / MAX(s.height, 1))); s = CGSizeMake(s.width * k, s.height * k);
            [glyph drawInRect:CGRectMake((side - s.width) / 2, (side - s.height) / 2, s.width, s.height)]; } }];
    [cache setObject:tile forKey:key]; return tile;
}
+ (UIImage *)tileForName:(NSString *)name side:(CGFloat)side { return [self tileWithSymbol:[self symbolForTweak:name] color:[self colorForName:name] side:side]; }

+ (void)applyAppearance {
    [UISwitch appearance].onTintColor = self.accent;
    [UISlider appearance].minimumTrackTintColor = self.accent;
    [UIProgressView appearance].progressTintColor = self.accent;
    UINavigationBar *bar = [UINavigationBar appearance];
    bar.largeTitleTextAttributes = @{ NSFontAttributeName: [self rounded:34 weight:UIFontWeightHeavy style:UIFontTextStyleLargeTitle], NSForegroundColorAttributeName: UIColor.labelColor };
    bar.titleTextAttributes = @{ NSFontAttributeName: [self rounded:17 weight:UIFontWeightBold style:UIFontTextStyleHeadline], NSForegroundColorAttributeName: UIColor.labelColor };
    [UITabBar appearance].tintColor = self.accent;
}
+ (void)roundContinuous:(UIView *)view radius:(CGFloat)radius { view.layer.cornerRadius = radius; view.layer.cornerCurve = kCACornerCurveContinuous; }
+ (void)softShadow:(UIView *)view {
    view.layer.shadowColor = UIColor.blackColor.CGColor; view.layer.shadowOpacity = 0.12; view.layer.shadowRadius = 18; view.layer.shadowOffset = CGSizeMake(0, 8);
}
+ (UIVisualEffectView *)glassCardWithCornerRadius:(CGFloat)radius {
    UIVisualEffect *effect = nil;
    // UIGlassEffect (iOS 26) through the runtime, so this also builds with an SDK that does not have it
    Class glass = NSClassFromString(@"UIGlassEffect");
    if (glass && [glass respondsToSelector:@selector(effectWithStyle:)]) effect = ((UIVisualEffect *(*)(id, SEL, NSInteger))objc_msgSend)(glass, @selector(effectWithStyle:), 0);      // UIGlassEffectStyleRegular
    if (!effect) effect = [UIBlurEffect effectWithStyle:UIBlurEffectStyleSystemThinMaterial];
    UIVisualEffectView *v = [[UIVisualEffectView alloc] initWithEffect:effect]; [self roundContinuous:v radius:radius]; v.clipsToBounds = YES;
    v.layer.borderWidth = 0.5; v.layer.borderColor = [UIColor colorWithWhite:1 alpha:0.18].CGColor;
    return v;
}
+ (void)animateAppearanceOfCell:(UITableViewCell *)cell at:(NSIndexPath *)ip inTable:(UITableView *)table {
    if (self.reduceMotion || !cell || !ip || !table) return;
    NSMutableSet *seen = objc_getAssociatedObject(table, kSeenRows); if (!seen) { seen = [NSMutableSet set]; objc_setAssociatedObject(table, kSeenRows, seen, OBJC_ASSOCIATION_RETAIN_NONATOMIC); }
    NSString *key = [NSString stringWithFormat:@"%ld.%ld", (long)ip.section, (long)ip.row]; if ([seen containsObject:key]) return; [seen addObject:key];
    cell.alpha = 0; cell.transform = CGAffineTransformMakeTranslation(0, 16);
    [UIView animateWithDuration:0.6 delay:MIN(ip.row + ip.section * 2, 12) * 0.035 usingSpringWithDamping:0.82 initialSpringVelocity:0.3
                        options:UIViewAnimationOptionAllowUserInteraction | UIViewAnimationOptionBeginFromCurrentState
                     animations:^{ cell.alpha = 1; cell.transform = CGAffineTransformIdentity; } completion:nil];
}
+ (void)tapHaptic { UIImpactFeedbackGenerator *g = [[UIImpactFeedbackGenerator alloc] initWithStyle:UIImpactFeedbackStyleMedium]; [g impactOccurred]; }
+ (void)successHaptic { UINotificationFeedbackGenerator *g = [UINotificationFeedbackGenerator new]; [g notificationOccurred:UINotificationFeedbackTypeSuccess]; }
+ (void)showSuccessIn:(nullable UIView *)view {
    if (!view) return; [self successHaptic];
    CGFloat side = 124; UIVisualEffectView *card = [self glassCardWithCornerRadius:32];
    card.frame = CGRectMake((view.bounds.size.width - side) / 2, (view.bounds.size.height - side) / 2, side, side);
    card.autoresizingMask = UIViewAutoresizingFlexibleLeftMargin | UIViewAutoresizingFlexibleRightMargin | UIViewAutoresizingFlexibleTopMargin | UIViewAutoresizingFlexibleBottomMargin;
    card.userInteractionEnabled = NO; [view addSubview:card];
    CAShapeLayer *disc = [CAShapeLayer layer]; disc.path = [UIBezierPath bezierPathWithOvalInRect:CGRectMake(side / 2 - 34, side / 2 - 34, 68, 68)].CGPath;
    disc.fillColor = [self.success resolvedColorWithTraitCollection:view.traitCollection].CGColor; [card.contentView.layer addSublayer:disc];
    UIBezierPath *tick = [UIBezierPath bezierPath]; [tick moveToPoint:CGPointMake(side / 2 - 15, side / 2 + 1)]; [tick addLineToPoint:CGPointMake(side / 2 - 4, side / 2 + 12)]; [tick addLineToPoint:CGPointMake(side / 2 + 17, side / 2 - 11)];
    CAShapeLayer *mark = [CAShapeLayer layer]; mark.path = tick.CGPath; mark.strokeColor = UIColor.whiteColor.CGColor; mark.fillColor = UIColor.clearColor.CGColor;
    mark.lineWidth = 6; mark.lineCap = kCALineCapRound; mark.lineJoin = kCALineJoinRound; [card.contentView.layer addSublayer:mark];
    UIAccessibilityPostNotification(UIAccessibilityAnnouncementNotification, NSLocalizedString(@"Done", nil));
    if (!self.reduceMotion) {
        CABasicAnimation *draw = [CABasicAnimation animationWithKeyPath:@"strokeEnd"]; draw.fromValue = @0; draw.toValue = @1; draw.duration = 0.38; draw.beginTime = CACurrentMediaTime() + 0.15;
        draw.fillMode = kCAFillModeBackwards; draw.timingFunction = [CAMediaTimingFunction functionWithName:kCAMediaTimingFunctionEaseOut]; [mark addAnimation:draw forKey:@"draw"];
        card.transform = CGAffineTransformMakeScale(0.6, 0.6); card.alpha = 0;
        [UIView animateWithDuration:0.5 delay:0 usingSpringWithDamping:0.6 initialSpringVelocity:0.8 options:0 animations:^{ card.transform = CGAffineTransformIdentity; card.alpha = 1; } completion:nil];
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.2 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
        [UIView animateWithDuration:0.3 delay:0 options:UIViewAnimationOptionCurveEaseIn | UIViewAnimationOptionBeginFromCurrentState animations:^{ card.alpha = 0; if (!JTheme.reduceMotion) card.transform = CGAffineTransformMakeScale(0.9, 0.9); } completion:^(BOOL f) { [card removeFromSuperview]; }]; });
}
@end

// ---------------- gradient view ----------------
@implementation JGradientView
+ (Class)layerClass { return CAGradientLayer.class; }
- (CAGradientLayer *)gradient { return (CAGradientLayer *)self.layer; }
- (instancetype)initWithFrame:(CGRect)frame {
    if ((self = [super initWithFrame:frame])) { _colors = JTheme.heroColors; self.gradient.startPoint = CGPointMake(0, 0.5); self.gradient.endPoint = CGPointMake(1, 0.5); self.userInteractionEnabled = NO; [self apply];
        [self registerForTraitChanges:@[UITraitUserInterfaceStyle.class] withAction:@selector(apply)];
        [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(startFlowing) name:UIApplicationWillEnterForegroundNotification object:nil]; }
    return self;
}
- (void)dealloc { [NSNotificationCenter.defaultCenter removeObserver:self]; }
- (void)apply { self.gradient.colors = cg(_colors, self.traitCollection); }
- (void)setColors:(NSArray<UIColor *> *)colors { _colors = [colors copy]; [self apply]; }
- (void)didMoveToWindow { [super didMoveToWindow]; if (self.window) [self startFlowing]; }
- (void)startFlowing {
    [self.gradient removeAnimationForKey:@"flow"]; if (JTheme.reduceMotion || !self.window || _colors.count < 2) return;
    NSArray *from = cg(_colors, self.traitCollection); NSMutableArray *to = [from mutableCopy]; [to addObject:to.firstObject]; [to removeObjectAtIndex:0];
    CABasicAnimation *flow = [CABasicAnimation animationWithKeyPath:@"colors"]; flow.fromValue = from; flow.toValue = to; flow.duration = 3.6; flow.autoreverses = YES; flow.repeatCount = HUGE_VALF;
    flow.removedOnCompletion = NO; flow.timingFunction = [CAMediaTimingFunction functionWithName:kCAMediaTimingFunctionEaseInEaseOut]; [self.gradient addAnimation:flow forKey:@"flow"];
}
@end

// ---------------- gradient word ----------------
@implementation JGradientLabel { JGradientView *_paint; }
- (instancetype)initWithFrame:(CGRect)frame {
    if ((self = [super initWithFrame:frame])) {
        _label = [UILabel new]; _paint = [[JGradientView alloc] initWithFrame:self.bounds]; _paint.gradient.startPoint = CGPointMake(0, 0); _paint.gradient.endPoint = CGPointMake(1, 1);
        [self addSubview:_paint]; _paint.maskView = _label;      // the word cuts the gradient out self.isAccessibilityElement = YES; self.accessibilityTraits = UIAccessibilityTraitHeader;
    }
    return self;
}
- (NSArray<UIColor *> *)colors { return _paint.colors; }
- (void)setColors:(NSArray<UIColor *> *)colors { _paint.colors = colors; }
- (NSString *)accessibilityLabel { return _label.text; }
- (CGSize)intrinsicContentSize { return _label.intrinsicContentSize; }
- (void)layoutSubviews { [super layoutSubviews]; _paint.frame = self.bounds; _label.frame = _paint.bounds; }
@end

// ---------------- hero button ----------------
@implementation JHeroButton { CALayer *_clip; CAGradientLayer *_fill, *_shine; UILabel *_titleLabel, *_subLabel; UIImageView *_icon; UIActivityIndicatorView *_spin; UIStackView *_texts; CGFloat _laidOutWidth; }
- (instancetype)initWithFrame:(CGRect)frame {
    if (!(self = [super initWithFrame:frame])) return nil;
    _colors = JTheme.heroColors; _symbol = @"bolt.fill"; _title = @"";
    self.layer.shadowColor = JTheme.pink.CGColor; self.layer.shadowOffset = CGSizeMake(0, 10); self.layer.shadowRadius = 20; self.layer.shadowOpacity = 0.45;
    _clip = [CALayer layer]; _clip.masksToBounds = YES; _clip.cornerCurve = kCACornerCurveContinuous; _clip.borderWidth = 1; _clip.borderColor = [UIColor colorWithWhite:1 alpha:0.28].CGColor; [self.layer addSublayer:_clip];
    _fill = [CAGradientLayer layer]; _fill.startPoint = CGPointMake(0, 0.5); _fill.endPoint = CGPointMake(1, 0.5); [_clip addSublayer:_fill];
    _shine = [CAGradientLayer layer]; _shine.startPoint = CGPointMake(0, 0.5); _shine.endPoint = CGPointMake(1, 0.5);
    _shine.colors = @[(__bridge id)[UIColor colorWithWhite:1 alpha:0].CGColor, (__bridge id)[UIColor colorWithWhite:1 alpha:0.42].CGColor, (__bridge id)[UIColor colorWithWhite:1 alpha:0].CGColor];
    _shine.locations = @[@0.2, @0.5, @0.8]; _shine.opacity = 0; [_clip addSublayer:_shine];
    _icon = [UIImageView new]; _icon.tintColor = UIColor.whiteColor; _icon.contentMode = UIViewContentModeScaleAspectFit;
    _spin = [[UIActivityIndicatorView alloc] initWithActivityIndicatorStyle:UIActivityIndicatorViewStyleMedium]; _spin.color = UIColor.whiteColor; _spin.hidesWhenStopped = YES;
    _titleLabel = [UILabel new]; _titleLabel.font = [JTheme rounded:21 weight:UIFontWeightHeavy style:UIFontTextStyleTitle3]; _titleLabel.textColor = UIColor.whiteColor; _titleLabel.adjustsFontForContentSizeCategory = YES; _titleLabel.adjustsFontSizeToFitWidth = YES; _titleLabel.minimumScaleFactor = 0.7;
    _subLabel = [UILabel new]; _subLabel.font = [JTheme rounded:12 weight:UIFontWeightSemibold style:UIFontTextStyleCaption1]; _subLabel.textColor = [UIColor colorWithWhite:1 alpha:0.85]; _subLabel.adjustsFontForContentSizeCategory = YES; _subLabel.adjustsFontSizeToFitWidth = YES; _subLabel.minimumScaleFactor = 0.7;
    _texts = [[UIStackView alloc] initWithArrangedSubviews:@[_titleLabel, _subLabel]]; _texts.axis = UILayoutConstraintAxisVertical; _texts.alignment = UIStackViewAlignmentLeading; _texts.spacing = 0;
    UIView *mark = [UIView new]; [mark addSubview:_icon]; [mark addSubview:_spin]; _icon.translatesAutoresizingMaskIntoConstraints = NO; _spin.translatesAutoresizingMaskIntoConstraints = NO; mark.translatesAutoresizingMaskIntoConstraints = NO;
    UIStackView *row = [[UIStackView alloc] initWithArrangedSubviews:@[mark, _texts]]; row.spacing = 12; row.alignment = UIStackViewAlignmentCenter; row.translatesAutoresizingMaskIntoConstraints = NO; row.userInteractionEnabled = NO;
    [self addSubview:row];
    [NSLayoutConstraint activateConstraints:@[
        [mark.widthAnchor constraintEqualToConstant:30], [mark.heightAnchor constraintEqualToConstant:30],
        [_icon.centerXAnchor constraintEqualToAnchor:mark.centerXAnchor], [_icon.centerYAnchor constraintEqualToAnchor:mark.centerYAnchor], [_icon.widthAnchor constraintEqualToConstant:26], [_icon.heightAnchor constraintEqualToConstant:26],
        [_spin.centerXAnchor constraintEqualToAnchor:mark.centerXAnchor], [_spin.centerYAnchor constraintEqualToAnchor:mark.centerYAnchor],
        [row.centerXAnchor constraintEqualToAnchor:self.centerXAnchor], [row.centerYAnchor constraintEqualToAnchor:self.centerYAnchor],
        [row.leadingAnchor constraintGreaterThanOrEqualToAnchor:self.leadingAnchor constant:20], [row.trailingAnchor constraintLessThanOrEqualToAnchor:self.trailingAnchor constant:-20] ]];
    self.isAccessibilityElement = YES; self.accessibilityTraits = UIAccessibilityTraitButton;
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(startAnimations) name:UIApplicationWillEnterForegroundNotification object:nil];
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(startAnimations) name:UIAccessibilityReduceMotionStatusDidChangeNotification object:nil];
    [self registerForTraitChanges:@[UITraitUserInterfaceStyle.class] withAction:@selector(applyColors)];
    [self refreshContent]; [self applyColors];
    return self;
}
- (void)dealloc { [NSNotificationCenter.defaultCenter removeObserver:self]; }
- (CGSize)intrinsicContentSize { return CGSizeMake(UIViewNoIntrinsicMetric, 68); }
- (void)applyColors { _fill.colors = cg(_colors, self.traitCollection); self.layer.shadowColor = [_colors.count > 1 ? _colors[1] : JTheme.pink resolvedColorWithTraitCollection:self.traitCollection].CGColor; }
- (void)setColors:(NSArray<UIColor *> *)colors { _colors = [colors copy]; [self applyColors]; [self startAnimations]; }
- (void)refreshContent {
    _titleLabel.text = _title; _subLabel.text = _subtitle; _subLabel.hidden = _subtitle.length == 0;
    _icon.image = [UIImage systemImageNamed:_symbol withConfiguration:[UIImageSymbolConfiguration configurationWithPointSize:22 weight:UIImageSymbolWeightBold]];
    if (_busy) { _icon.hidden = YES; [_spin startAnimating]; } else { [_spin stopAnimating]; _icon.hidden = NO; }
}
- (void)setTitle:(NSString *)title { _title = [title copy] ?: @""; [self refreshContent]; }
- (void)setSubtitle:(NSString *)subtitle { _subtitle = [subtitle copy]; [self refreshContent]; }
- (void)setSymbol:(NSString *)symbol { _symbol = [symbol copy] ?: @"bolt.fill"; [self refreshContent]; }
- (void)setBusy:(BOOL)busy { if (_busy == busy) return; _busy = busy; [self refreshContent]; [self startAnimations]; }
- (void)setCalm:(BOOL)calm { if (_calm == calm) return; _calm = calm; [self startAnimations]; }
- (NSString *)accessibilityLabel { return _title; }
- (NSString *)accessibilityValue { return _subtitle; }
- (void)layoutSubviews {
    [super layoutSubviews]; CGRect b = self.bounds; CGFloat r = b.size.height / 2;
    [CATransaction begin]; [CATransaction setDisableActions:YES];
    _clip.frame = b; _clip.cornerRadius = r; _fill.frame = b; _shine.frame = CGRectMake(0, 0, b.size.width * 0.55, b.size.height); _shine.position = CGPointMake(-b.size.width * 0.3, b.size.height / 2);
    self.layer.shadowPath = [UIBezierPath bezierPathWithRoundedRect:CGRectInset(b, 10, 4) cornerRadius:r].CGPath;
    [CATransaction commit];
    if (fabs(_laidOutWidth - b.size.width) > 0.5) { _laidOutWidth = b.size.width; [self startAnimations]; }
}
- (void)didMoveToWindow { [super didMoveToWindow]; [self startAnimations]; }
- (void)startAnimations {
    [_shine removeAllAnimations]; [self.layer removeAnimationForKey:@"glow"]; [self.layer removeAnimationForKey:@"glowRadius"]; [_fill removeAnimationForKey:@"flow"];
    _shine.opacity = 0; self.layer.shadowOpacity = _calm ? 0.28 : 0.45;
    if (JTheme.reduceMotion || !self.window || self.bounds.size.width < 1) return;
    CGFloat w = self.bounds.size.width, h = self.bounds.size.height; _shine.opacity = 1;
    CABasicAnimation *sweep = [CABasicAnimation animationWithKeyPath:@"position.x"]; sweep.fromValue = @(-w * 0.3); sweep.toValue = @(w * 1.3);
    sweep.duration = _busy ? 0.9 : 1.6; sweep.timingFunction = [CAMediaTimingFunction functionWithName:kCAMediaTimingFunctionEaseInEaseOut];
    CAAnimationGroup *shimmer = [CAAnimationGroup animation]; shimmer.animations = @[sweep]; shimmer.duration = sweep.duration + (_busy ? 0.15 : 1.9); shimmer.repeatCount = HUGE_VALF; shimmer.removedOnCompletion = NO;
    [_shine addAnimation:shimmer forKey:@"shimmer"]; _shine.position = CGPointMake(-w * 0.3, h / 2);
    if (!_calm) {
        CABasicAnimation *glow = [CABasicAnimation animationWithKeyPath:@"shadowOpacity"]; glow.fromValue = @0.25; glow.toValue = @0.8;
        CABasicAnimation *spread = [CABasicAnimation animationWithKeyPath:@"shadowRadius"]; spread.fromValue = @14; spread.toValue = @26;
        for (CABasicAnimation *a in @[glow, spread]) { a.duration = _busy ? 0.7 : 1.5; a.autoreverses = YES; a.repeatCount = HUGE_VALF; a.removedOnCompletion = NO; a.timingFunction = [CAMediaTimingFunction functionWithName:kCAMediaTimingFunctionEaseInEaseOut]; }
        [self.layer addAnimation:glow forKey:@"glow"]; [self.layer addAnimation:spread forKey:@"glowRadius"];
    }
    if (_colors.count > 1) {
        NSArray *from = cg(_colors, self.traitCollection); NSMutableArray *to = [from mutableCopy]; [to addObject:to.firstObject]; [to removeObjectAtIndex:0];
        CABasicAnimation *flow = [CABasicAnimation animationWithKeyPath:@"colors"]; flow.fromValue = from; flow.toValue = to; flow.duration = 4; flow.autoreverses = YES; flow.repeatCount = HUGE_VALF; flow.removedOnCompletion = NO;
        [_fill addAnimation:flow forKey:@"flow"];
    }
}
- (BOOL)beginTrackingWithTouch:(UITouch *)touch withEvent:(UIEvent *)event { if (self.enabled) [JTheme tapHaptic]; return [super beginTrackingWithTouch:touch withEvent:event]; }
- (void)setHighlighted:(BOOL)highlighted {
    BOOL was = self.highlighted; [super setHighlighted:highlighted]; if (was == highlighted) return;
    if (JTheme.reduceMotion) { self.alpha = highlighted ? 0.8 : 1; return; }
    [UIView animateWithDuration:highlighted ? 0.18 : 0.5 delay:0 usingSpringWithDamping:highlighted ? 1 : 0.5 initialSpringVelocity:0.6 options:UIViewAnimationOptionAllowUserInteraction | UIViewAnimationOptionBeginFromCurrentState
                     animations:^{ self.transform = highlighted ? CGAffineTransformMakeScale(0.95, 0.95) : CGAffineTransformIdentity; } completion:nil];
}
- (void)setEnabled:(BOOL)enabled { [super setEnabled:enabled]; self.alpha = enabled ? 1 : 0.55; }
@end
