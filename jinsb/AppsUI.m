//  AppsUI.m - the "Apps" tab: choose an app, choose its tweaks, inject. (The work: AppInject.m.)
#import "AppInject.h"
#import "Bridge.h"
#import "Prefs.h"
#import "Sources.h"
#import "Theme.h"

// The icons come from SpringBoard once per app and are kept as files; a row shows a placeholder until its icon is there.
static UIImage *fitted(UIImage *i) {
    CGRect r = CGRectMake(0, 0, 40, 40); return [[[UIGraphicsImageRenderer alloc] initWithSize:r.size] imageWithActions:^(UIGraphicsImageRendererContext *c) { [[UIBezierPath bezierPathWithRoundedRect:r cornerRadius:40 * 0.225] addClip]; [i drawInRect:r]; }];
}
static UIImage *app_icon(NSString *bundle, void (^later)(UIImage *)) {
    static NSCache *cache; static dispatch_queue_t q; static NSString *dir; static dispatch_once_t once;
    dispatch_once(&once, ^{ cache = [NSCache new]; q = dispatch_queue_create("jinsb.icons", DISPATCH_QUEUE_SERIAL);
        dir = [NSSearchPathForDirectoriesInDomains(NSCachesDirectory, NSUserDomainMask, YES)[0] stringByAppendingPathComponent:@"icons"]; [NSFileManager.defaultManager createDirectoryAtPath:dir withIntermediateDirectories:YES attributes:nil error:nil]; });
    UIImage *known = [cache objectForKey:bundle]; if (known) return known;
    dispatch_async(q, ^{ @autoreleasepool {
        UIImage *i = [cache objectForKey:bundle]; NSString *p = [dir stringByAppendingPathComponent:[bundle stringByAppendingString:@".png"]];
        if (!i) { i = [UIImage imageWithContentsOfFile:p]; if (!i && !rl_app_icon(bundle, p)) i = [UIImage imageWithContentsOfFile:p]; if (i) { i = fitted(i); [cache setObject:i forKey:bundle]; } }
        if (i) dispatch_async(dispatch_get_main_queue(), ^{ later(i); }); } });
    return [JTheme tileWithSymbol:@"app.fill" color:[JTheme colorForName:bundle] side:40];      // until the real icon is there
}

// ---------------- one app ----------------
@interface AppPageController : UITableViewController
- (instancetype)initWithBundle:(NSString *)bundle name:(NSString *)name;
@end
@implementation AppPageController { NSString *_bundle, *_name; NSArray<NSDictionary *> *_tweaks; BOOL _busy; }
- (instancetype)initWithBundle:(NSString *)bundle name:(NSString *)name {
    if ((self = [super initWithStyle:UITableViewStyleInsetGrouped])) { _bundle = [bundle copy]; _name = [name copy]; self.title = name; } return self;
}
- (void)reload { _tweaks = app_tweaks(_bundle); [self.tableView reloadData]; }
- (void)viewDidLoad { [super viewDidLoad]; [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(reload) name:SourcesChanged object:nil];
    self.navigationItem.largeTitleDisplayMode = UINavigationItemLargeTitleDisplayModeNever; [self buildHeader]; }
- (void)buildHeader {        // the app's icon, big, and its name: as on a store page
    UIView *head = [[UIView alloc] initWithFrame:CGRectMake(0, 0, self.view.bounds.size.width, 150)];
    UIImageView *icon = [UIImageView new]; icon.translatesAutoresizingMaskIntoConstraints = NO; icon.contentMode = UIViewContentModeScaleAspectFill; icon.clipsToBounds = YES; [JTheme roundContinuous:icon radius:76 * 0.225];
    NSString *file = [[NSSearchPathForDirectoriesInDomains(NSCachesDirectory, NSUserDomainMask, YES)[0] stringByAppendingPathComponent:@"icons"] stringByAppendingPathComponent:[_bundle stringByAppendingString:@".png"]];
    __weak UIImageView *shown = icon; icon.image = [UIImage imageWithContentsOfFile:file] ?: app_icon(_bundle, ^(UIImage *i) { shown.image = i; });
    UIView *halo = [UIView new]; halo.translatesAutoresizingMaskIntoConstraints = NO; [JTheme roundContinuous:halo radius:76 * 0.225]; halo.backgroundColor = UIColor.systemBackgroundColor;
    halo.layer.shadowColor = [JTheme colorForName:_bundle].CGColor; halo.layer.shadowOpacity = 0.45; halo.layer.shadowRadius = 18; halo.layer.shadowOffset = CGSizeMake(0, 8);
    UILabel *name = [UILabel new]; name.translatesAutoresizingMaskIntoConstraints = NO; name.text = _name; name.font = [JTheme rounded:22 weight:UIFontWeightBold style:UIFontTextStyleTitle2]; name.adjustsFontForContentSizeCategory = YES; name.textAlignment = NSTextAlignmentCenter;
    [head addSubview:halo]; [head addSubview:icon]; [head addSubview:name];
    [NSLayoutConstraint activateConstraints:@[[icon.topAnchor constraintEqualToAnchor:head.topAnchor constant:14], [icon.centerXAnchor constraintEqualToAnchor:head.centerXAnchor],
        [icon.widthAnchor constraintEqualToConstant:76], [icon.heightAnchor constraintEqualToConstant:76],
        [halo.topAnchor constraintEqualToAnchor:icon.topAnchor], [halo.bottomAnchor constraintEqualToAnchor:icon.bottomAnchor], [halo.leadingAnchor constraintEqualToAnchor:icon.leadingAnchor], [halo.trailingAnchor constraintEqualToAnchor:icon.trailingAnchor],
        [name.topAnchor constraintEqualToAnchor:icon.bottomAnchor constant:12], [name.leadingAnchor constraintEqualToAnchor:head.leadingAnchor constant:20], [name.trailingAnchor constraintEqualToAnchor:head.trailingAnchor constant:-20]]];
    self.tableView.tableHeaderView = head;
}
- (void)viewWillAppear:(BOOL)animated { [super viewWillAppear:animated]; [self reload]; }
- (NSInteger)numberOfSectionsInTableView:(UITableView *)tv { return 2; }
- (NSInteger)tableView:(UITableView *)tv numberOfRowsInSection:(NSInteger)s { return s ? 1 : MAX(_tweaks.count, 1); }
- (NSString *)tableView:(UITableView *)tv titleForHeaderInSection:(NSInteger)s { return s ? nil : T(@"Tweaks"); }
- (NSString *)tableView:(UITableView *)tv titleForFooterInSection:(NSInteger)s { return s ? T(@"The tweaks stay until the app is closed. Keep jinsb open in the background.") : nil; }
- (UITableViewCell *)tableView:(UITableView *)tv cellForRowAtIndexPath:(NSIndexPath *)ip {
    UITableViewCell *cell = [[UITableViewCell alloc] initWithStyle:UITableViewCellStyleSubtitle reuseIdentifier:nil];
    if (ip.section) {         // a gradient pill; the row itself takes the tap, as before
        BOOL on = app_is_running_tweaks(_bundle); cell.backgroundConfiguration = [UIBackgroundConfiguration clearConfiguration]; cell.selectionStyle = UITableViewCellSelectionStyleNone;
        JHeroButton *pill = [JHeroButton new]; pill.userInteractionEnabled = NO; pill.translatesAutoresizingMaskIntoConstraints = NO; pill.busy = _busy; pill.calm = on && !_busy;
        pill.title = _busy ? T(@"Injecting…") : on ? T(@"Open") : T(@"Inject"); pill.symbol = on ? @"arrow.up.forward.app.fill" : @"bolt.fill";
        pill.colors = on && !_busy ? @[JTheme.success, JTheme.cyan, JTheme.violet] : JTheme.heroColors;
        [cell.contentView addSubview:pill];
        [NSLayoutConstraint activateConstraints:@[[pill.topAnchor constraintEqualToAnchor:cell.contentView.topAnchor constant:6], [pill.bottomAnchor constraintEqualToAnchor:cell.contentView.bottomAnchor constant:-6],
            [pill.leadingAnchor constraintEqualToAnchor:cell.contentView.leadingAnchor], [pill.trailingAnchor constraintEqualToAnchor:cell.contentView.trailingAnchor], [pill.heightAnchor constraintEqualToConstant:60]]];
        cell.isAccessibilityElement = YES; cell.accessibilityLabel = pill.title; cell.accessibilityTraits = UIAccessibilityTraitButton; return cell; }
    if (!_tweaks.count) { cell.textLabel.text = T(@"No tweak for this app is installed"); cell.textLabel.textColor = UIColor.secondaryLabelColor; cell.selectionStyle = UITableViewCellSelectionStyleNone; return cell; }
    NSDictionary *p = _tweaks[ip.row]; NSString *identifier = p[@"id"]; BOOL settings = prefs_schema(identifier).count > 0;
    cell.textLabel.text = p[@"name"] ?: identifier; cell.detailTextLabel.text = [NSString stringWithFormat:@"%@%@", p[@"version"] ?: @"", settings ? [@" · " stringByAppendingString:T(@"Settings")] : @""]; cell.detailTextLabel.textColor = UIColor.secondaryLabelColor;
    cell.textLabel.font = [JTheme rounded:17 weight:UIFontWeightSemibold style:UIFontTextStyleHeadline]; cell.textLabel.adjustsFontForContentSizeCategory = YES;
    cell.imageView.image = [JTheme tileForName:p[@"name"] ?: identifier side:34]; __weak UITableViewCell *iconCell = cell;
    sources_icon(p, ^(UIImage *image) { if (image) iconCell.imageView.image = [[[UIGraphicsImageRenderer alloc] initWithSize:CGSizeMake(34, 34)] imageWithActions:^(UIGraphicsImageRendererContext *c) {
        [[UIBezierPath bezierPathWithRoundedRect:CGRectMake(0, 0, 34, 34) cornerRadius:34 * 0.27] addClip]; [image drawInRect:CGRectMake(0, 0, 34, 34)]; }]; });
    cell.selectionStyle = settings ? UITableViewCellSelectionStyleDefault : UITableViewCellSelectionStyleNone;
    UISwitch *sw = [UISwitch new]; sw.on = rl_tweak_on(identifier);
    [sw addAction:[UIAction actionWithHandler:^(UIAction *a) { BOOL on = ((UISwitch *)a.sender).on; rl_tweak_set(identifier, on); tweak_script_set_active(identifier, on); }] forControlEvents:UIControlEventValueChanged];
    cell.accessoryView = sw; return cell;
}
- (void)tableView:(UITableView *)tv didSelectRowAtIndexPath:(NSIndexPath *)ip {
    [tv deselectRowAtIndexPath:ip animated:YES];
    if (!ip.section) { if (!_tweaks.count) return; NSDictionary *p = _tweaks[ip.row]; if (!prefs_schema(p[@"id"]).count) return;
        TweakPrefsViewController *page = [[TweakPrefsViewController alloc] initWithTweak:p[@"id"]]; page.title = p[@"name"] ?: p[@"id"]; [self.navigationController pushViewController:page animated:YES]; return; }
    if (_busy) return; [JTheme tapHaptic]; _busy = YES; [self reload];
    app_inject(_bundle, ^(NSString *error) { self->_busy = NO; [self reload]; if (!error) { [JTheme showSuccessIn:self.navigationController.view ?: self.view]; return; }
        UIAlertController *a = [UIAlertController alertControllerWithTitle:self->_name message:error preferredStyle:UIAlertControllerStyleAlert];
        [a addAction:[UIAlertAction actionWithTitle:T(@"OK") style:UIAlertActionStyleCancel handler:nil]]; [self presentViewController:a animated:YES completion:nil]; });
}
- (BOOL)tableView:(UITableView *)tv canEditRowAtIndexPath:(NSIndexPath *)ip { return !ip.section && _tweaks.count; }
- (void)tableView:(UITableView *)tv willDisplayCell:(UITableViewCell *)cell forRowAtIndexPath:(NSIndexPath *)ip { [JTheme animateAppearanceOfCell:cell at:ip inTable:tv]; }
- (UISwipeActionsConfiguration *)tableView:(UITableView *)tv trailingSwipeActionsConfigurationForRowAtIndexPath:(NSIndexPath *)ip {
    if (ip.section || !_tweaks.count) return nil; NSString *identifier = _tweaks[ip.row][@"id"];
    return [UISwipeActionsConfiguration configurationWithActions:@[[UIContextualAction contextualActionWithStyle:UIContextualActionStyleDestructive title:T(@"Remove") handler:^(UIContextualAction *a, UIView *v, void (^done)(BOOL)) { sources_uninstall(identifier); done(YES); }]]];
}
@end

// ---------------- the apps ----------------
@implementation AppsViewController { NSArray<TargetApp *> *_with, *_others; }
- (instancetype)init { return [super initWithStyle:UITableViewStyleInsetGrouped]; }
- (void)viewDidLoad { [super viewDidLoad]; self.title = T(@"Apps"); [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(reload) name:SourcesChanged object:nil]; }
- (void)viewWillAppear:(BOOL)animated { [super viewWillAppear:animated]; [self reload]; }
- (void)reload {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        NSArray<TargetApp *> *all = app_list(); NSMutableArray *with = [NSMutableArray array], *others = [NSMutableArray array]; NSMutableSet *seen = [NSMutableSet set];
        NSUserDefaults *d = NSUserDefaults.standardUserDefaults; NSMutableDictionary *names = [([d dictionaryForKey:@"appNames"] ?: @{}) mutableCopy], *before = [names copy];      // the names of apps with tweaks, for the time before Inject
        for (TargetApp *a in all) if (a.name.length && app_tweaks(a.bundle).count) names[a.bundle] = a.name;
        if (![names isEqual:before]) [d setObject:names forKey:@"appNames"];
        for (TargetApp *a in all) { [seen addObject:a.bundle]; [app_tweaks(a.bundle).count ? with : others addObject:a]; }
        for (NSDictionary *p in sources_installed()) { NSString *b = p[@"app"]; if (![b isKindOfClass:NSString.class] || [seen containsObject:b]) continue; [seen addObject:b];       // before Inject the list of apps is empty
            TargetApp *a = [TargetApp new]; a.bundle = b; a.name = names[b] ?: b; [with addObject:a]; }
        dispatch_async(dispatch_get_main_queue(), ^{ self->_with = with; self->_others = others; [self.tableView reloadData]; }); });
}
- (NSInteger)numberOfSectionsInTableView:(UITableView *)tv { return 2; }
- (NSInteger)tableView:(UITableView *)tv numberOfRowsInSection:(NSInteger)s { return s ? _others.count : _with.count; }
- (NSString *)tableView:(UITableView *)tv titleForHeaderInSection:(NSInteger)s { return s ? (_others.count ? T(@"Other apps") : nil) : T(@"With tweaks"); }
- (NSString *)tableView:(UITableView *)tv titleForFooterInSection:(NSInteger)s { return s ? nil : !g_rl_ready ? T(@"Tap Inject on the Log tab first.") : _with.count ? nil : T(@"Tweaks for apps come from the Sources tab."); }
- (UITableViewCell *)tableView:(UITableView *)tv cellForRowAtIndexPath:(NSIndexPath *)ip {
    TargetApp *a = (ip.section ? _others : _with)[ip.row]; UITableViewCell *cell = [[UITableViewCell alloc] initWithStyle:UITableViewCellStyleSubtitle reuseIdentifier:nil];
    cell.textLabel.text = a.name; cell.textLabel.font = [JTheme rounded:17 weight:UIFontWeightSemibold style:UIFontTextStyleHeadline]; cell.textLabel.adjustsFontForContentSizeCategory = YES; __weak UITableViewCell *shown = cell; cell.imageView.image = app_icon(a.bundle, ^(UIImage *i) { shown.imageView.image = i; }); cell.accessoryType = UITableViewCellAccessoryDisclosureIndicator; cell.detailTextLabel.textColor = UIColor.secondaryLabelColor;
    if (!ip.section) { NSMutableArray *names = [NSMutableArray array]; for (NSDictionary *p in app_tweaks(a.bundle)) [names addObject:p[@"name"] ?: p[@"id"]];
        cell.detailTextLabel.text = [NSString stringWithFormat:@"%@%@", [names componentsJoinedByString:@", "], app_is_running_tweaks(a.bundle) ? [@" · " stringByAppendingString:T(@"running")] : @""];
        if (app_is_running_tweaks(a.bundle)) {       // a green seal beside the chevron
            UIImageView *seal = [[UIImageView alloc] initWithImage:[UIImage systemImageNamed:@"checkmark.seal.fill" withConfiguration:[UIImageSymbolConfiguration configurationWithPointSize:17 weight:UIImageSymbolWeightSemibold]]]; seal.tintColor = JTheme.success;
            UIImageView *chevron = [[UIImageView alloc] initWithImage:[UIImage systemImageNamed:@"chevron.right" withConfiguration:[UIImageSymbolConfiguration configurationWithPointSize:13 weight:UIImageSymbolWeightSemibold]]]; chevron.tintColor = UIColor.tertiaryLabelColor;
            UIStackView *both = [[UIStackView alloc] initWithArrangedSubviews:@[seal, chevron]]; both.spacing = 10; both.alignment = UIStackViewAlignmentCenter;
            both.frame = (CGRect){CGPointZero, [both systemLayoutSizeFittingSize:UILayoutFittingCompressedSize]}; cell.accessoryView = both; } }
    return cell;
}
- (void)tableView:(UITableView *)tv willDisplayCell:(UITableViewCell *)cell forRowAtIndexPath:(NSIndexPath *)ip { [JTheme animateAppearanceOfCell:cell at:ip inTable:tv]; }
- (void)tableView:(UITableView *)tv didSelectRowAtIndexPath:(NSIndexPath *)ip {
    TargetApp *a = (ip.section ? _others : _with)[ip.row]; [self.navigationController pushViewController:[[AppPageController alloc] initWithBundle:a.bundle name:a.name] animated:YES];
}
@end
